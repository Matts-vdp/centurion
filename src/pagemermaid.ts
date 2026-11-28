import { createHash } from 'node:crypto';

/** The app's two renderings of one diagram, kept by the manager for tabs and exports. */
export type PageDiagram = { light: string; dark: string };

export function isPageDiagramKey(key: unknown): key is string {
  return typeof key === 'string' && /^[a-f0-9]{64}-[1-9]\d{0,5}$/.test(key);
}

const TAG_END = /(?:"[^"]*"|'[^']*'|[^'">])*?>/.source;
const PAGE_TAG = new RegExp([
  /<!--[\s\S]*?(?:-->|$)/.source,
  String.raw`<(script|style|textarea|title|template|c-visual)\b${TAG_END}[\s\S]*?(?:<\/\1\s*>|$)`,
  String.raw`(<pre\b(${TAG_END}))([\s\S]*?)(<\/pre\s*>)`,
  /<\/?[a-z][\w-]*/.source + TAG_END,
].join('|'), 'gi');
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

type DiagramSource = { open: string; body: string; close: string; offset: number; key: string };

/** Only authored diagrams, with a key stable across edits elsewhere in the page. Duplicate sources get distinct keys. */
export function mapPageDiagrams(html: string, visit: (diagram: DiagramSource) => string): string {
  const copies = new Map<string, number>();
  const parts: string[] = [];
  let end = 0;
  for (const m of html.matchAll(PAGE_TAG)) {
    const [whole, , open, attrs, body, close] = m;
    if (!open) continue;
    const cls = [...attrs.matchAll(ATTRIBUTE)].find((a) => a[1].toLowerCase() === 'class');
    if (!cls || !(cls[2] ?? cls[3] ?? cls[4] ?? '').split(/[\t\n\f\r ]+/).includes('mermaid')) continue;
    const hash = createHash('sha256').update(body.replace(/\r\n?/g, '\n').trim()).digest('hex');
    const copy = (copies.get(hash) ?? 0) + 1;
    copies.set(hash, copy);
    parts.push(html.slice(end, m.index), visit({ open, body, close, offset: m.index, key: `${hash}-${copy}` }));
    end = m.index + whole.length;
  }
  return parts.length ? parts.join('') + html.slice(end) : html;
}

// The diagram headers recognized by the bundled Mermaid version. Actual syntax is checked by the renderer.
const DIAGRAM_TYPE = /^(?:architecture-beta|block(?:-beta)?|C4(?:Context|Container|Component|Dynamic|Deployment)|classDiagram(?:-v2)?|cynefin-beta|erDiagram|eventmodeling(?:-beta)?|flowchart(?:-elk)?|gantt|gitGraph|graph|info|ishikawa(?:-beta)?|journey|kanban|mindmap|packet(?:-beta)?|pie|quadrantChart|radar-beta|railroad(?:-ebnf|-abnf|-peg)?-beta|requirement(?:Diagram)?|sankey(?:-beta)?|sequenceDiagram|stateDiagram(?:-v2)?|swimlane-beta|timeline|treeView-beta|treemap(?:-beta)?|venn-beta|wardley-beta|xychart(?:-beta)?)(?=[\s;:]|$)/;

export function knownDiagramType(body: string): boolean {
  // Mermaid allows front matter and %% comments before the diagram type.
  const trimmed = body.trimStart();
  const source = trimmed.startsWith('---') ? trimmed.replace(/^---[ \t]*\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m, '') : trimmed;
  const header = source.replace(/%%\{[\s\S]*?\}%%/g, '').split(/\r?\n/).map((line) => line.trim()).find((line) => line && !line.startsWith('%%'));
  return !!header && DIAGRAM_TYPE.test(header);
}
