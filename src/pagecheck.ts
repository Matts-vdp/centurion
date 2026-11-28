import { checkPageText, sortPageIssues, type PageIssue } from './pagecheck-text.js';
import { knownDiagramType, mapPageDiagrams } from './pagemermaid.js';
import { checkReferences, type VisualReferences } from './visualcheck.js';
export { attr, formatPageIssues, KIT_TAGS, PAGE_BUDGET, type PageIssue } from './pagecheck-text.js';

export type CheckOptions = { extraTags?: string[]; references?: VisualReferences };

/** Page warnings, including file, expert and excerpt checks for the shared visual components. */
export async function checkPage(html: string, { extraTags, references }: CheckOptions = {}): Promise<PageIssue[]> {
  const jobs: Promise<PageIssue[]>[] = [];
  const diagrams: PageIssue[] = [];
  const source = mapPageDiagrams(html, ({ open, body, close, offset }) => {
    if (!knownDiagramType(body)) {
      const line = html.slice(0, offset).split('\n').length;
      diagrams.push({ line, message: '<pre class="mermaid"> needs a known Mermaid diagram type, such as flowchart, sequenceDiagram or stateDiagram-v2.' });
    }
    // Colour comes from the theme's classes; colours set by hand break in the other theme.
    const set = /^[ \t]*(style|classDef|linkStyle)\b/m.exec(body);
    if (set) {
      const line = html.slice(0, offset + open.length + set.index).split('\n').length;
      diagrams.push({ line, message: `Mermaid \`${set[1]}\` sets colours by hand, which breaks in the other theme. Put a class on the node instead: ok, bad, warn, accent or hue0 to hue5 (\`A[Ping]:::ok\`).` });
    }
    // Mermaid source, including any label markup, is not page HTML.
    return open + body.replace(/[^\r\n]/g, ' ') + close;
  });
  const issues = checkPageText(source, {
    extraTags,
    onVisual: (nodes, first) => {
      if (references) jobs.push(checkReferences(nodes, references).then(({ errors, warnings }) =>
        [...errors, ...warnings].map(({ line, message }) => ({ line: first + line - 1, message }))));
    },
  });
  return sortPageIssues(issues.concat(diagrams, ...await Promise.all(jobs)));
}
