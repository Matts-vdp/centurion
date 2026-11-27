import { mkdir, readdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createSdkMcpServer, tool, type McpSdkServerConfigWithInstance } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { guideDir, packageVersion } from './paths.js';
import { assembleGuide, GUIDE_PATTERNS, GUIDE_TARGETS, guideReader, type GuidePart, type GuideRequest } from './guide.js';
import { checkPage } from './pagecheck.js';
import { exportPage, exportTarget, MAX_PAGE_BYTES, recordVersion, servePage, type LayoutIssue, type LayoutReport } from './pages.js';
import { resolveInside } from './files.js';
import type { Manager } from './manager.js';
import type { AgentRecord } from './types.js';
import { parseVisual, splitFileLink, walkVisual, type VisualAsk, type VisualCode, type VisualIssue, type VisualNode } from './visual.js';
import { findVisualBlocks, resolveTurn } from './visualblocks.js';

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };
const text = (t: string, isError = false): ToolResult => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError } : {}) });

/** How long show_page waits for an open panel to render the page and measure it. */
export const LAYOUT_WAIT_MS = 8000;

const PAGE_DESCRIPTION = `Opens an HTML page you wrote in a panel beside the chat. The user reads it, picks options and comments on it; their answers and notes come with their next message.

**When.** When the user asks for a page. Unasked, only when it clearly beats a reply: a decision, a plan, an investigation, a review, a report on several tracks. Replies under about 150 words stay replies, and a picture or two goes in the reply as a visual.

**First** call \`visual_guide({ task, pattern, target: "page" })\`: it returns the writing and design rules, the kit's components and the pattern with its skeleton. Write the page in \`.centurion/pages/<name>.html\` unless the repo's instructions name another place.

**Then** fix what the result's warnings name, by editing the page in place. In your reply, say in one line what the page holds and what you need from the user; don't repeat the page.`;

const GUIDE_DESCRIPTION = `Returns the guide for explaining with visuals and pages: the writing rules and the components reference (the visual markup), plus what you ask for. Call it before your first visual or page in a conversation, and again for a pattern or a page. The shared parts come only on the first call in a conversation; pass full: true when you no longer have them.`;

const EXPORT_DESCRIPTION = `Writes a standalone copy of a page to keep or share, such as a plan to commit in docs/: one HTML file that opens in any browser without Centurion (the kit inlined, <c-code> excerpts baked as the lines are now). The answers the user has given on the page go along as current choices a reader can still change; notes and earlier versions stay out. The copy is generated: to change it, edit the page and export again.`;

/** `show_page`, `visual_guide` and `export_page` (the `display` server's tools). Links are checked against that agent's experts and folders. */
export function displayTools(manager: Manager, agentId: string) {
  return [
  tool(
    'show_page',
    PAGE_DESCRIPTION,
    {
      path: z.string().describe('The page: an .html file inside your folder (relative to it, or absolute), usually .centurion/pages/<name>.html.'),
      title: z.string().optional().describe("A few words for the panel and the transcript. Optional: the page's <title> otherwise."),
    },
    async (args) => showPage(manager, agentId, args.path, args.title),
  ),
  tool(
    'visual_guide',
    GUIDE_DESCRIPTION,
    {
      task: z.string().describe('One line on what you are explaining, such as "compare two caching options for the auth repo".'),
      pattern: z
        .enum(GUIDE_PATTERNS)
        .optional()
        .describe("Adds the pattern for this kind of explanation: decision (choices the user makes), plan (work before it starts), explanation (how something works, an investigation's answer), review (findings on code or a document), report (what several tracks or tasks did). A short answer with one visual needs none."),
      target: z.enum(GUIDE_TARGETS).optional().describe("reply (the default): visuals in your reply. page: a page for show_page; adds the design rules, the page rules, the kit's components and the skeleton."),
      html: z.boolean().optional().describe('Adds the design rules for HTML you write yourself (typography, layout, colour, raw SVG and charts). Implied by target: "page".'),
      full: z.boolean().optional().describe('Send the shared parts again (after a summary, or in a subagent that never got them).'),
    },
    async (args) => text(await visualGuide(manager, agentId, args)),
  ),
  tool(
    'export_page',
    EXPORT_DESCRIPTION,
    {
      path: z.string().describe('The page to copy: an .html file inside your folder (relative to it, or absolute).'),
      to: z.string().describe('Where to write the copy: an .html path inside your folder (relative to it, or absolute), outside .centurion/pages/, such as docs/plan.html. Missing folders are created.'),
      overwrite: z.boolean().optional().describe('Replace the file when it exists. Without it, an existing file is left as it is.'),
    },
    async (args) => writeCopy(manager, agentId, args.path, args.to, args.overwrite === true),
  ),
  ];
}

/** `show_page`: checks the file, keeps the shown version, opens it in the user's panel and reports what it found. */
async function showPage(manager: Manager, agentId: string, given: string, title: string | undefined): Promise<ToolResult> {
  const { roots } = manager.pageFoldersOf(agentId);
  const file = await findFile(roots, given);
  const where = `your folder${roots.length > 1 ? 's' : ''}`;
  if (!file) return text(`${given}: no such file in ${where}. Write the page first (usually .centurion/pages/<name>.html), then call show_page with its path.`, true);
  if (!/\.html?$/i.test(file)) return text(`${given} is not an .html file. Pages are HTML.`, true);
  const size = (await stat(file)).size;
  if (size > MAX_PAGE_BYTES) return text(`${given} is ${Math.round(size / 1024)} KB; pages stay under ${MAX_PAGE_BYTES / 1024} KB. Cut it, or split it into pages.`, true);

  const source = await readFile(file, 'utf8');
  const issues = [...checkPage(source, { extraTags: await savedTags(manager, agentId) }), ...(await checkPageLinks(manager, agentId, source, roots))].sort((a, b) => a.line - b.line);
  let served: string[];
  try {
    served = (await servePage(file, roots)).warnings;
  } catch (err) {
    return text(`The page could not be prepared: ${err instanceof Error ? err.message : String(err)}`, true);
  }
  const version = await recordVersion(file);
  const name = title?.trim() || /<title\b[^>]*>([^<]*)<\/title>/i.exec(source)?.[1]?.trim() || null;
  const layout = await manager.pages.show({ agentId, path: file, title: name, version }, LAYOUT_WAIT_MS);
  const nobody = manager.pages.viewers() === 0;

  const parts: string[] = [];
  const warnings = [...issues.map((i) => `- line ${i.line}: ${i.message}`), ...served.map((w) => `- ${w}`)];
  parts.push(
    warnings.length
      ? `Opened beside the chat (version ${version}, ${file}), with warnings. Fix them by editing the page in place, then call show_page again:\n${warnings.join('\n')}`
      : `Opened beside the chat (version ${version}, ${file}).`,
  );
  parts.push(layoutText(layout, nobody));
  parts.push("Don't repeat the page in your reply: say in one line what it holds and what you need from the user.");
  return text(parts.join('\n\n'));
}

/** `export_page`: a standalone copy of a page, written inside the agent's folders. */
async function writeCopy(manager: Manager, agentId: string, given: string, to: string, overwrite: boolean): Promise<ToolResult> {
  const { roots } = manager.pageFoldersOf(agentId);
  const file = await findFile(roots, given);
  if (!file) return text(`${given}: no such file in your folder${roots.length > 1 ? 's' : ''}.`, true);
  if (!/\.html?$/i.test(file)) return text(`${given} is not an .html file. Pages are HTML.`, true);
  const exists = `${to} already exists. Pass overwrite: true to replace it, or pick another path.`;
  try {
    const target = await exportTarget(roots, to);
    if (target.exists) {
      const [page, copy] = await Promise.all([realpath(file), realpath(target.file)]);
      if (path.relative(page, copy) === '') return text(`${to} is the page itself. Write the copy to another path.`, true);
      if (!overwrite) return text(exists, true);
    }
    const answers = manager.pages.answersFor(file);
    const { html, warnings } = await exportPage(file, roots, answers);
    await mkdir(path.dirname(target.file), { recursive: true });
    await writeFile(target.file, html, { flag: overwrite ? 'w' : 'wx' });
    const parts = [
      `Wrote ${target.file} (${Math.round(Buffer.byteLength(html) / 1024)} KB): a standalone copy that opens in any browser without Centurion.`,
      answers.length
        ? `Answers: ${answers.length} included as current choices, which a reader can still change. They are what the page panel last showed.`
        : "Exported without answers: Centurion knows none for this page. It learns them from a page panel that shows the page, and forgets them when it restarts. If the user has answered, they can open the page and use Save as HTML, or open it so you can export again.",
    ];
    if (warnings.length) parts.push(`Warnings (the copy shows an error line in their place):\n${warnings.map((w) => `- ${w}`).join('\n')}`);
    return text(parts.join('\n\n'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') return text(exists, true);
    return text(`The copy was not written: ${err instanceof Error ? err.message : String(err)}`, true);
  }
}

/** `file:` and `expert:` links must name a file in the page's folders or an agent of this chat. */
async function checkPageLinks(manager: Manager, agentId: string, source: string, roots: string[]): Promise<{ line: number; message: string }[]> {
  const out: { line: number; message: string }[] = [];
  const where = `your folder${roots.length > 1 ? 's' : ''}`;
  const jobs: Promise<void>[] = [];
  for (const m of source.matchAll(/<a\b[^>]*?\bhref\s*=\s*(["'])((?:file|expert):[^"']*)\1/gi)) {
    const link = m[2].trim();
    const line = source.slice(0, m.index).split('\n').length;
    if (link.startsWith('expert:')) {
      const name = link.slice(7).trim().toLowerCase();
      if (!linkableAgents(manager, agentId).some((a) => a.id.toLowerCase() === name || a.name.toLowerCase() === name)) {
        out.push({ line, message: `${link}: no expert by that name or id in this chat.` });
      }
    } else {
      const { path: p } = splitFileLink(link);
      jobs.push(
        findFile(roots, p).then((found) => {
          if (!found) out.push({ line, message: `${link}: no such file in ${where}. Link only files that exist.` });
        }),
      );
    }
  }
  await Promise.all(jobs);
  return out;
}

function layoutText(report: LayoutReport | null, nobody: boolean): string {
  if (!report) {
    return nobody
      ? 'No page panel is open, so the layout was not checked; only the text checks ran.'
      : `No page panel rendered the page within ${LAYOUT_WAIT_MS / 1000} s (the user may not be looking at this chat), so the layout was not checked; only the text checks ran.`;
  }
  const main = report.width > 0 ? report : null;
  const narrow = report.narrow && report.narrow.width > 0 ? report.narrow : null;
  if (!main && !narrow) return 'The panel opened the page but had no size yet (the window may be hidden), so the layout was not checked; only the text checks ran.';
  const at = main && narrow
    ? `${main.width} px (the panel) and ${narrow.width} px (a narrower panel)`
    : main ? `${main.width} px wide (the panel)` : `${narrow!.width} px wide (the usual panel width)`;
  // An issue the narrow render shares with the panel's is listed once; the others say where they were seen.
  const same = (a: LayoutIssue, b: LayoutIssue) => a.kind === b.kind && a.selector === b.selector;
  const issues = [
    ...(main?.issues ?? []).map((i) => ({ i, only: '' })),
    ...(narrow?.issues ?? []).filter((i) => !main?.issues.some((m) => same(m, i))).map((i) => ({ i, only: main ? ` (at ${narrow!.width} px only)` : '' })),
  ];
  if (!issues.length) return `Layout at ${at}: no overflow, clipped text or overlaps.`;
  const lines = issues.slice(0, 12).map(({ i, only }) => `- ${i.kind}: ${i.label}${i.line ? ` (line ${i.line})` : ''}${i.detail ? `: ${i.detail}` : ''}${only}`);
  if (issues.length > 12) lines.push(`- and ${issues.length - 12} more`);
  return `Layout at ${at}, measured in the real render. Fix these:\n${lines.join('\n')}`;
}

/**
 * The Stop hook's check of a turn's visual blocks (docs/visual-blocks-plan.md 3.2): every block in the turn's
 * assistant texts, parsed strictly, then its links, files, images and `Code` excerpts checked as for a page.
 * Returns the reason to send back or the validated inline questions (parse warnings alone don't block).
 */
export async function checkReplyVisuals(manager: Manager, agentId: string, texts: string[], corrections: ReadonlySet<number> = new Set()): Promise<{ reason: string | null; asks: VisualAsk[] }> {
  const { blocks } = resolveTurn(texts.map((text) => ({ text })), corrections);
  if (!blocks.length) return { reason: null, asks: [] };
  const allowAsk = manager.get(agentId).kind !== 'expert';
  const reports: string[] = [];
  const asks = new Map<string, VisualAsk>();
  const ids = new Map<string, number>();
  for (const [i, t] of texts.entries()) {
    if (corrections.has(i)) continue;
    for (const b of findVisualBlocks(t)) if (b.id) ids.set(b.id, (ids.get(b.id) ?? 0) + 1);
  }
  const twice = [...ids].filter(([, n]) => n > 1).map(([id]) => id);
  for (const b of blocks) {
    const parsed = parseVisual(b.source, { allowAsk });
    const issues: VisualIssue[] = [...parsed.errors];
    if (!issues.length) {
      const checked = await checkReferences(manager, agentId, parsed.nodes);
      issues.push(...checked.errors, ...checked.warnings);
      walkVisual(parsed.nodes, (node) => {
        if (node.type !== 'ask') return;
        if (asks.has(node.key)) issues.push({ line: node.line, message: `Duplicate <Ask> key "${node.key}" in this reply.` });
        else asks.set(node.key, node);
      });
    }
    if (!issues.length) continue;
    const name = b.id ? `\`\`\`visual id=${b.id}` : `visual ${b.key} (it has no id: write its fix as \`\`\`visual id=${b.key})`;
    reports.push(`${name}:\n${issues.sort((x, y) => x.line - y.line).map((i) => `- line ${i.line}: ${i.message}`).join('\n')}`);
  }
  if (twice.length) reports.push(`id ${twice.map((id) => `"${id}"`).join(', ')} is used by more than one visual in this reply; a later block replaces the earlier one. Give each visual its own id.`);
  if (!reports.length) return { reason: null, asks: [...asks.values()] };
  const guide = guideCalled(manager, agentId) ? '' : '\n\nYou have not called visual_guide in this conversation: call it first, it has the markup.';
  const reason = `Some visuals in your reply can't be drawn as written (line numbers count from the line after the opening fence):\n\n${reports.join('\n\n')}\n\nReply with only the corrected blocks, each with the same id, and no other text: they replace the broken ones in place, and the rest of your reply stays as it is.${guide}`;
  return { reason, asks: [] };
}

/** Whether this agent's conversation got the guide (`visual_guide`) already. */
export function guideCalled(manager: Manager, agentId: string): boolean {
  const session = manager.get(agentId).sessionId;
  return !!session && manager.guideSent.get(agentId)?.session === session;
}

/**
 * `visual_guide`: the guide's parts (the chat's own replacements in `<prompts>/guide/` first) and, for a page, the
 * saved components. Shared parts go out once per session (`Manager.guideSent`), unless `full`.
 */
async function visualGuide(manager: Manager, agentId: string, req: GuideRequest): Promise<string> {
  const { prompts, chat } = manager.pageFoldersOf(agentId);
  const { sessionId: session, kind } = manager.get(agentId);
  const record = manager.guideSent.get(agentId);
  const sent = session && record?.session === session ? record.parts : new Set<GuidePart>();
  let saved = '';
  if (req.target === 'page') {
    const kit = await savedComponents(chat);
    saved = kit.length
      ? `# Saved components\n\nIn .centurion/pages/kit/ of the chat's folder. Reuse them when they fit (copy their markup, styles and script into the page):\n${kit.map((s) => `- ${s.file}${s.summary ? `: ${s.summary}` : ''}`).join('\n')}`
      : '# Saved components\n\nNone yet in .centurion/pages/kit/.';
  }
  const out = await assembleGuide(req, sent, guideReader([path.join(prompts, 'guide'), guideDir]), saved, kind === 'orchestrator');
  if (session) manager.guideSent.set(agentId, { session, parts: new Set([...sent, ...out.sent]) });
  return out.text;
}

/** Files in the chat's `.centurion/pages/kit/`, each with its first comment or heading as a summary, and the c- tags it defines. */
async function savedComponents(chat: string): Promise<{ file: string; summary: string; tags: string[] }[]> {
  const dir = path.join(chat, '.centurion', 'pages', 'kit');
  let names: string[];
  try {
    names = (await readdir(dir)).filter((n) => /\.(html?|css|js|md)$/i.test(n)).sort().slice(0, 40);
  } catch {
    return [];
  }
  return Promise.all(
    names.map(async (file) => {
      let source = '';
      try {
        source = (await readFile(path.join(dir, file), 'utf8')).slice(0, 20_000);
      } catch {
        // unreadable
      }
      const summary = (/<!--\s*([^\n]*?)\s*(-->|\n)/.exec(source)?.[1] ?? /\/\*\*?\s*([^\n*]+)/.exec(source)?.[1] ?? /^#\s+(.+)$/m.exec(source)?.[1] ?? '').trim().slice(0, 140);
      const tags = [...new Set([...source.matchAll(/<(c-[a-z][\w-]*)/gi), ...source.matchAll(/define\(\s*['"](c-[a-z][\w-]*)/gi)].map((m) => m[1].toLowerCase()))];
      return { file, summary, tags };
    }),
  );
}

async function savedTags(manager: Manager, agentId: string): Promise<string[]> {
  return (await savedComponents(manager.pageFoldersOf(agentId).chat)).flatMap((s) => s.tags);
}

/** The agents an `expert:` link may name: the caller's chat and every expert in it. */
export function linkableAgents(manager: Manager, agentId: string): AgentRecord[] {
  const rec = manager.get(agentId);
  const root = rec.parentId ? manager.get(rec.parentId) : rec;
  return [root, ...manager.childrenOf(root.id)];
}

/** Links, code files and images must exist; code excerpts must match their file. */
async function checkReferences(manager: Manager, agentId: string, nodes: VisualNode[]): Promise<{ errors: VisualIssue[]; warnings: VisualIssue[] }> {
  const errors: VisualIssue[] = [];
  const warnings: VisualIssue[] = [];
  const rec = manager.get(agentId);
  const parent = rec.parentId ? manager.get(rec.parentId) : null;
  const roots = [rec.cwd, ...(parent && path.resolve(parent.cwd) !== path.resolve(rec.cwd) ? [parent.cwd] : [])];
  const where = `your folder${roots.length > 1 ? 's' : ''}`;
  const jobs: Promise<void>[] = [];

  walkVisual(nodes, (n) => {
    if ((n.type === 'card' || n.type === 'item') && n.link) {
      const link = n.link;
      if (link.startsWith('expert:')) {
        const name = link.slice(7).trim().toLowerCase();
        const found = linkableAgents(manager, agentId).some((a) => a.id.toLowerCase() === name || a.name.toLowerCase() === name);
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
async function findFile(roots: string[], p: string): Promise<string | null> {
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

/** The `display` tool server for one agent. */
export function createDisplayTools(manager: Manager, agentId: string): McpSdkServerConfigWithInstance {
  return createSdkMcpServer({ name: 'display', version: packageVersion, alwaysLoad: true, tools: displayTools(manager, agentId) });
}
