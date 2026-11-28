import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describeVisualElements } from './visual.js';

/**
 * `visual_guide`'s answer, put together from the files in `guide/` (docs/visual-blocks-plan.md 3.7): the shared
 * writing rules and the components reference, a pattern, the HTML design part and the page part. The shared parts
 * go out once per conversation; the caller keeps which ones it sent.
 */

export const GUIDE_PATTERNS = ['decision', 'plan', 'explanation', 'review', 'report'] as const;
export type GuidePattern = (typeof GUIDE_PATTERNS)[number];
export const GUIDE_TARGETS = ['reply', 'page'] as const;
export type GuideTarget = (typeof GUIDE_TARGETS)[number];

/** The parts that come once per conversation. */
export type GuidePart = 'writing' | 'components' | 'expertComponents' | 'html' | 'page';

export type GuideRequest = { task: string; pattern?: GuidePattern; target?: GuideTarget; html?: boolean; full?: boolean; recipe?: string | string[] };

/**
 * Reads a guide file by its name without `.md` (`writing`, `patterns/plan`); '' when there is none. `list` names the
 * files in a subfolder (`recipes`), across every folder the reader looks in.
 */
export type GuideReader = ((name: string) => Promise<string>) & { list?: (folder: string) => Promise<string[]> };

/** A recipe's one-line summary: its **Fits:** line. */
export function recipeSummary(text: string): string {
  return /^\*\*Fits:\*\*\s*(.+)$/m.exec(text)?.[1].trim() ?? '';
}

/** The recipes list that comes with the HTML design part: each name with when it fits. */
export async function recipeList(read: GuideReader): Promise<string> {
  const names = (await read.list?.('recipes')) ?? [];
  if (!names.length) return '';
  const lines = await Promise.all(names.map(async (n) => `- \`${n}\`: ${recipeSummary(await read(`recipes/${n}`))}`));
  return `## Recipes\n\nWorked figures and controls for levels 4 and 5, to adapt rather than invent. Get one in full with \`visual_guide({ task, recipe: "<name>" })\` when it fits; skip them when a cheaper form carries the shape.\n${lines.join('\n')}`;
}

/** The recipes asked for, in full, or what went wrong with their names. */
export async function recipesFor(names: string | string[], read: GuideReader): Promise<string> {
  const known = (await read.list?.('recipes')) ?? [];
  const parts = await Promise.all([names].flat().map(async (n) => {
    const name = n.trim().replace(/\.md$/, '');
    const text = known.includes(name) ? await read(`recipes/${name}`) : '';
    return text || `No recipe named "${name}". Recipes: ${known.join(', ') || 'none'}.`;
  }));
  return parts.join('\n\n---\n\n');
}

/** What a pattern file holds for one target: its shared sections, plus "In a reply" or "On a page". */
export function patternFor(text: string, target: GuideTarget): string {
  const drop = target === 'page' ? 'In a reply' : 'On a page';
  const sections = text.split(/^(?=## )/m);
  return sections
    .filter((s) => !new RegExp(`^## ${drop}\\s*$`, 'm').test(s.split('\n')[0]))
    .join('')
    .trim();
}

/** The components reference with its generated parts filled in from `src/visual.ts`. */
export function fillComponents(template: string, allowAsk = true): string {
  const values: Record<string, string> = describeVisualElements(allowAsk);
  const sections = allowAsk ? template : template.split(/^(?=## )/m).filter((s) => s.split(/\r?\n/, 1)[0] !== '## Inline questions').join('');
  return sections.replace(/\{\{(\w+)\}\}/g, (all, key: string) => values[key] ?? all).trim();
}

/**
 * The parts one call needs. Both targets use the components. Expert replies get the reference without Ask.
 */
export function partsFor(req: Pick<GuideRequest, 'target' | 'html'>, allowReplyAsk = true): GuidePart[] {
  const page = req.target === 'page';
  return ['writing', page || allowReplyAsk ? 'components' : 'expertComponents', ...(page || req.html ? (['html'] as const) : []), ...(page ? (['page'] as const) : [])];
}

const PART_NAMES: Record<GuidePart, string> = { writing: 'the writing rules', components: 'the components', expertComponents: 'the reply components', html: 'the HTML design rules', page: 'the page rules and the kit' };

/**
 * The guide for one call. `sent`: the shared parts this conversation already got; they are left out unless
 * `full`. Returns the text and the parts it sent.
 */
export async function assembleGuide(req: GuideRequest, sent: ReadonlySet<GuidePart>, read: GuideReader, saved = '', allowAsk = true): Promise<{ text: string; sent: GuidePart[] }> {
  const target = req.target ?? 'reply';
  const wanted = partsFor(req, allowAsk);
  const fresh = wanted.filter((p) => req.full || !sent.has(p));
  const earlier = wanted.filter((p) => !fresh.includes(p));
  const bodies = await Promise.all(fresh.map(async (p) => p === 'components' || p === 'expertComponents'
    ? fillComponents(await read('components'), p === 'components')
    : p === 'html' ? [await read('html'), await recipeList(read)].filter(Boolean).join('\n\n') : read(p)));
  const recipes = req.recipe && [req.recipe].flat().length ? await recipesFor(req.recipe, read) : '';
  const replyQuestions = allowAsk
    ? 'Prefer inline `Ask` with `Choice` options when the question belongs to a visual or paragraph. Use `ask_user` for standalone questions or triage.'
    : 'Use `ask_user` when you need the user to answer a question directly.';
  const pattern = req.pattern ? patternFor(await read(`patterns/${req.pattern}`), target).replaceAll('{{replyQuestions}}', replyQuestions) : '';

  const intro =
    target === 'page'
      ? `The page is for: ${req.task.trim()}\nWrite it to .centurion/pages/<name>.html (unless the repo's instructions name another place), then call show_page.`
      : `For: ${req.task.trim()}`;
  const again = earlier.length
    ? `${list(earlier.map((p) => PART_NAMES[p]))} are the ones from your earlier visual_guide call in this conversation, unchanged. If you no longer have them (after a summary, or in a subagent), call visual_guide again with full: true.`
    : '';
  const text = [intro, again, ...bodies, pattern, recipes, target === 'page' ? saved : ''].map((s) => s.trim()).filter(Boolean).join('\n\n---\n\n');
  return { text, sent: fresh };
}

function list(items: string[]): string {
  const s = items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A reader that takes a chat's replacement (`<prompts>/guide/<name>.md`) first, then the packaged file. */
export function guideReader(dirs: string[]): GuideReader {
  const read: GuideReader = async (name) => {
    for (const dir of dirs) {
      try {
        return (await readFile(path.join(dir, `${name}.md`), 'utf8')).trim();
      } catch {
        // the next one
      }
    }
    return '';
  };
  read.list = async (folder) => {
    const names = new Set<string>();
    for (const dir of dirs) {
      try {
        for (const f of await readdir(path.join(dir, folder))) if (/^[\w-]+\.md$/.test(f)) names.add(f.slice(0, -3));
      } catch {
        // none here
      }
    }
    return [...names].sort();
  };
  return read;
}
