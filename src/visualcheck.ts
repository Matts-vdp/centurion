import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { resolveInside } from './confine.js';
import { splitFileLink, walkVisual, type VisualCode, type VisualIssue, type VisualNode } from './visual.js';

export interface VisualReferences {
  roots: string[];
  expertExists?: (name: string) => boolean;
}

/** Links, code files and images must exist; code excerpts must match their file. */
export async function checkReferences(nodes: VisualNode[], { roots, expertExists }: VisualReferences): Promise<{ errors: VisualIssue[]; warnings: VisualIssue[] }> {
  const errors: VisualIssue[] = [];
  const warnings: VisualIssue[] = [];
  const where = `your folder${roots.length > 1 ? 's' : ''}`;
  const jobs: Promise<void>[] = [];

  walkVisual(nodes, (n) => {
    if ((n.type === 'card' || n.type === 'item') && n.link) {
      const link = n.link;
      if (link.startsWith('expert:')) {
        const name = link.slice(7).trim().toLowerCase();
        const found = expertExists?.(name);
        if (!found) errors.push({ line: n.line, message: `${link}: no expert by that name or id in this chat.` });
      } else if (link.startsWith('file:')) {
        const { path: p } = splitFileLink(link);
        jobs.push(
          findFile(roots, p).then((found) => {
            if (!found) errors.push({ line: n.line, message: `${link}: no such file in ${where}. Leave link off for code that doesn't exist yet.` });
          }),
        );
      }
    } else if (n.type === 'code' && n.file) {
      jobs.push(checkCode(roots, where, n, errors, warnings));
    } else if (n.type === 'image' && n.src) {
      const p = n.src.slice(5).trim();
      jobs.push(
        findFile(roots, p).then((found) => {
          if (!found) errors.push({ line: n.line, message: `${n.src}: no such image in ${where}.` });
        }),
      );
    }
  });
  await Promise.all(jobs);
  errors.sort((a, b) => a.line - b.line);
  warnings.sort((a, b) => a.line - b.line);
  return { errors, warnings };
}

/** The file must exist; with a line number, the excerpt must match the file there (a warning: it may have changed). */
async function checkCode(roots: string[], where: string, code: VisualCode, errors: VisualIssue[], warnings: VisualIssue[]): Promise<void> {
  const file = await findFile(roots, code.file!);
  if (!file) {
    errors.push({ line: code.line, message: `file="${code.file}": no such file in ${where}. Leave file off for code that doesn't exist yet.` });
    return;
  }
  if (code.start === undefined || code.lang === 'diff') return;
  try {
    if ((await stat(file)).size > 2_000_000) return;
    const lines = (await readFile(file, 'utf8')).replace(/\r\n?/g, '\n').split('\n');
    if (code.start > lines.length) {
      warnings.push({ line: code.line, message: `line="${code.start}" is past the end of ${code.file} (${lines.length} lines).` });
      return;
    }
    const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
    const wrong: number[] = [];
    for (const [i, l] of code.code.split('\n').entries()) {
      if (/^\s*(\.\.\.|…)\s*$/.test(l)) break; // an elision: the rest no longer lines up
      if (norm(l) !== norm(lines[code.start - 1 + i] ?? '')) wrong.push(code.start + i);
    }
    if (wrong.length) {
      warnings.push({
        line: code.line,
        message: `the code doesn't match ${code.file} at line${wrong.length > 1 ? 's' : ''} ${wrong.slice(0, 5).join(', ')}${wrong.length > 5 ? ', …' : ''}; copy the lines from the file and check line="…".`,
      });
    }
  } catch {
    // Unreadable: the existence check already passed.
  }
}

/** The absolute path of a file in one of the roots, or null. */
export async function findFile(roots: string[], p: string): Promise<string | null> {
  for (const root of roots) {
    let rel = p;
    if (path.isAbsolute(p)) {
      rel = path.relative(root, p);
      if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
    }
    try {
      const full = await resolveInside(root, rel);
      if ((await stat(full)).isFile()) return full;
    } catch {
      // Not in this root.
    }
  }
  return null;
}
