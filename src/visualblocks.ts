/**
 * Visual and HTML blocks in reply text (docs/visual-blocks-plan.md 3.1, 3.2), found the
 * way CommonMark finds fences, and how a turn's later blocks replace earlier ones with the same id. Shared by the
 * manager (the Stop hook check and the recorded reply) and the UI (drawing), so no Node or DOM dependencies.
 */

export type VisualBlock = {
  kind: 'visual' | 'html';
  /** The id from the info string, or null. */
  id: string | null;
  /** The markup between the fences. */
  source: string;
  /** Offsets of the whole block in its text, fences included, `end` after the closing fence's line break. */
  start: number;
  end: number;
  /** 1-based line of the opening fence in its text. */
  line: number;
};

/** A block with its key in the turn: its id, or its position among the turn's blocks ("2") when it has none. */
export type KeyedBlock = VisualBlock & { key: string; text: number };

/** The live message Claude Code sends with a Stop hook's reason, which is not a prompt from the user. */
export const STOP_HOOK_FEEDBACK = /^Stop hook feedback:/;
/** The `system` / `notification` key Claude Code emits when a Stop hook blocks. */
export const STOP_HOOK_NOTIFICATION = 'stop-hook-error';

const ID = /^[A-Za-z0-9][\w.-]{0,39}$/;

/** The id in an info string like `visual id=flow` (also `id="flow"`); null without one or when it isn't a short name. */
export function blockId(info: string): string | null {
  const m = /(?:^|\s)id\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(info);
  const id = (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim();
  return ID.test(id) ? id : null;
}

/** Every visual and HTML block in a Markdown text, in order. Other fences are skipped whole. */
export function findVisualBlocks(text: string): VisualBlock[] {
  const out: VisualBlock[] = [];
  const lines = text.split('\n');
  let offset = 0;
  let open: { char: string; size: number; block: Pick<VisualBlock, 'kind' | 'id' | 'start' | 'line'> | null; body: number } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const lineEnd = offset + raw.length + (i < lines.length - 1 ? 1 : 0);
    const line = raw.replace(/\r$/, '');
    if (!open) {
      const m = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (m && !(m[1][0] === '`' && m[2].includes('`'))) {
        const info = m[2].trim();
        const kind = info.split(/\s/, 1)[0];
        const block = kind === 'visual' || kind === 'html' ? { kind, id: blockId(info), start: offset, line: i + 1 } as const : null;
        open = { char: m[1][0], size: m[1].length, block, body: lineEnd };
      }
    } else {
      const m = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (m && m[1][0] === open.char && m[1].length >= open.size) {
        if (open.block) out.push({ ...open.block, source: text.slice(open.body, offset).replace(/\r?\n$/, ''), end: lineEnd });
        open = null;
      }
    }
    offset = lineEnd;
  }
  // A fence left open runs to the end of the text (CommonMark).
  if (open?.block) out.push({ ...open.block, source: text.slice(open.body), end: text.length });
  return out;
}

/** A text of a turn, and whether a tool call came between it and the text before it. */
export type TurnText = { text: string; afterTool?: boolean };

/**
 * The turn's texts with every block at its latest version: a later block with the same key replaces the earlier
 * one where it stands (and is removed where it is), and a correction (a text after the hook blocked the stop, or one
 * that follows the previous text directly and holds only blocks that replace earlier ones) disappears: null.
 * `corrections`, when given, names the correction texts exactly (the manager knows them); otherwise they are guessed.
 * Blocks without an id are keyed by their position among the turn's blocks, so a fix can name them (`id=2`).
 */
export function resolveTurn(texts: TurnText[], corrections?: ReadonlySet<number>): { texts: (string | null)[]; blocks: KeyedBlock[] } {
  const blocks: KeyedBlock[] = [];
  const isCorrection: boolean[] = [];
  const byKey = new Map<string, KeyedBlock>();
  texts.forEach((t, i) => {
    const found = findVisualBlocks(t.text);
    const correction = corrections
      ? corrections.has(i)
      : i > 0 && !t.afterTool && found.length > 0 && found.every((b) => b.id !== null && byKey.has(b.id));
    isCorrection.push(correction);
    for (const b of found) {
      const key = b.id ?? (correction ? null : String(blocks.length + 1));
      if (key === null) continue;
      const keyed: KeyedBlock = { ...b, key, text: i };
      if (!correction) blocks.push(keyed);
      const previous = byKey.get(key);
      byKey.set(key, previous ? { ...previous, kind: b.kind, source: b.source } : keyed);
      // A repeated key outside a correction moves the newer version into the first one's place.
      if (!correction && blocks.filter((x) => x.key === key).length > 1) blocks.pop();
    }
  });

  const out = texts.map((t, i) => {
    if (isCorrection[i]) return null;
    const found = findVisualBlocks(t.text);
    const own = blocks.filter((b) => b.text === i);
    let result = '';
    let at = 0;
    for (const b of found) {
      result += t.text.slice(at, b.start);
      at = b.end;
      const first = own.find((x) => x.start === b.start);
      if (!first) continue; // a later copy of an earlier key: drawn in the first one's place
      const latest = byKey.get(first.key)!;
      const old = t.text.slice(b.start, b.end);
      result += latest.source === b.source && latest.kind === b.kind ? old : fence(latest, old);
    }
    result += t.text.slice(at);
    return result;
  });
  return { texts: out, blocks: blocks.map((b) => byKey.get(b.key)!) };
}

/** Rewrite with a fence long enough for the replacement's source. */
function fence({ key, kind, source }: KeyedBlock, old: string): string {
  const [, indent, marks] = /^( {0,3})(`{3,}|~{3,})/.exec(old)!;
  let size = marks.length;
  for (const m of source.matchAll(/^ {0,3}(`{3,}|~{3,})[^\S\n]*$/gm)) {
    if (m[1][0] === marks[0]) size = Math.max(size, m[1].length + 1);
  }
  const delimiter = marks[0].repeat(size);
  const newline = old.includes('\r\n') ? '\r\n' : '\n';
  const end = old.endsWith('\n') ? newline : '';
  return `${indent}${delimiter}${kind} id=${key}${newline}${source}${newline}${indent}${delimiter}${end}`;
}
