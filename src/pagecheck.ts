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
