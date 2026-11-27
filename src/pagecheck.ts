import { checkPageText, sortPageIssues, type PageIssue } from './pagecheck-text.js';
import { checkReferences, type VisualReferences } from './visualcheck.js';
export { attr, formatPageIssues, KIT_TAGS, PAGE_BUDGET, type PageIssue } from './pagecheck-text.js';

export type CheckOptions = { extraTags?: string[]; references?: VisualReferences };

/** Page warnings, including file, expert and excerpt checks for the shared visual components. */
export async function checkPage(html: string, { extraTags, references }: CheckOptions = {}): Promise<PageIssue[]> {
  const jobs: Promise<PageIssue[]>[] = [];
  const issues = checkPageText(html, {
    extraTags,
    onVisual: (nodes, first) => {
      if (references) jobs.push(checkReferences(nodes, references).then(({ errors, warnings }) =>
        [...errors, ...warnings].map(({ line, message }) => ({ line: first + line - 1, message }))));
    },
  });
  return sortPageIssues(issues.concat(...await Promise.all(jobs)));
}
