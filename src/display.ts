import { readFileSync } from 'node:fs';
import { mkdir, readdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createSdkMcpServer, tool, type McpSdkServerConfigWithInstance } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { packageVersion, pagesGuideDir } from './paths.js';
import { checkPage } from './pagecheck.js';
import { exportPage, exportTarget, MAX_PAGE_BYTES, recordVersion, servePage, type LayoutIssue, type LayoutReport } from './pages.js';
import { resolveInside } from './files.js';
import type { Manager } from './manager.js';
import type { AgentRecord } from './types.js';
import { formatIssues, parseVisual, splitFileLink, VISUAL_ICONS, VISUAL_LIMITS, VISUAL_TONES, walkVisual, type VisualCode, type VisualIssue, type VisualNode } from './visual.js';

const L = VISUAL_LIMITS;

const DESCRIPTION = `Show the user a small visual in the chat, drawn in the app's own style. Use it when structure is the point: options side by side while planning, hypotheses and evidence while investigating, a flow, a result, a folder layout or call tree, what happened when, a few numbers. Don't use it for decoration, for a single fact, or instead of an answer. The visual and your text are read together, so don't say things twice: let the visual carry the structure (the options, steps, items, numbers) and don't list or restate them in your text. Your text says what the visual can't: what it means, why, your recommendation, what you need from the user, what happens next. Refer to it briefly ("the second option") instead of repeating it. It returns at once; carry on with your reply. For bigger diagrams (many nodes, arrows that loop back, sequence diagrams, state machines, data models, charts with axes, pies, gantt), write a \`\`\`mermaid code block in your reply instead; the app renders it.

Markup: JSX-like, but only string attributes and flags, never code expressions.
Boxes
- <Column> stacks children, <Row> puts them side by side (at most ${L.rowChildren}; they stack on narrow screens). The flag arrows draws an arrow from each child to the next. A Row directly inside an arrowed Column is a branch: the arrow fans out to each of its children.
- <Card title="…"> a box. Text inside the tag is its body (plain text, \`code\` allowed, under ${L.text} characters). Cards inside a card become its rows (no box of their own): use that for lists, findings, pros and cons. Optional: icon, tone, badge="short tag", meta="quiet text on the right" (a time, a size, file.ts:42), value="42" (a key number; the title becomes its label) with change="+3%", progress="60" or "3/5", repo="repo name", link, arrow.
- arrow="label" labels the arrow coming INTO that element from the previous sibling (so never on the first child), or on each child of a branch Row its own arrow. Keep labels under ${L.arrow} characters.
Lines
- <Tree> with nested <Item title="…">: folder layouts, call trees, component trees, the shape of a config. The user can fold items that have children; the flag collapsed starts one folded. Text inside an Item is a short note.
- <Timeline> with <Item when="10:42" title="…">: what happened or what comes next (an incident, a run, the PRs of a plan). Items after the one with tone="running" show as still to come. Items don't nest here.
- Item also takes icon, tone, meta and link; its note can also be note="…".
Details and evidence
- <More> inside a Card or an Item: details the user opens with a click (reasoning, evidence), so lists stay short. Text and <Code> only, under ${L.more} characters of text.
- <Code file="src/a.ts" line="40" mark="42">…</Code>: an excerpt of at most ${L.codeLines} lines, written as is (no escaping) up to </Code>. file lets the user open it; line is the file's line number of the first line; mark ("42", "42-44") highlights the lines that matter, in the same numbers. lang="diff" colours +/- lines. Copy the lines from the file: they are checked against it.
Other
- <Bars title="…" unit="ms"> with <Bar label="…" value="420" />: a few numbers compared (at most ${L.bars}).
- <Image src="file:shots/a.png" caption="…" />: an image from your folder, such as a screenshot you took.
Shared
- tone: ${VISUAL_TONES.join(', ')} (no tone means neutral). Use it only for meaning: ok = done/good, bad = failed/risk/the cause, warn = caution, running = in progress, accent = the recommended or new thing. Never pick colours yourself.
- link: file:<path> or file:<path>:<line> (relative to your folder; only for code that exists, so leave it off for planned files and library code), expert:<name> (one of your experts, or your chat), or an https URL. The user can click it.
- icon: one of ${VISUAL_ICONS.join(', ')}.
Limits: ${L.depth} levels of boxes, trees ${L.treeDepth} deep, ${L.elements} elements, titles under ${L.title} characters. Several elements at the top level stack.

Examples:
<Column arrows>
  <Card icon="monitor" title="Web app">Sends the login form</Card>
  <Card icon="key-round" title="Auth service" repo="auth" arrow="POST /login">Checks the password, issues a token</Card>
  <Row>
    <Card icon="server" title="API" arrow="valid token" />
    <Card icon="circle-x" title="401 page" tone="bad" arrow="expired" />
  </Row>
</Column>

Planning, options and how it lands:
<Row>
  <Card title="Refresh in the API client" badge="Recommended" tone="accent">
    One place catches every 401 and retries once.
    <Card icon="check" tone="ok" title="Callers don't change" />
    <Card icon="x" tone="bad" title="The client learns about auth" />
    <More>The client already sets the headers, so it holds the token anyway.</More>
  </Card>
  <Card title="Refresh in a React hook">
    <Card icon="check" tone="ok" title="Easy to follow per screen" />
    <Card icon="x" tone="bad" title="Misses background requests" />
  </Card>
</Row>
<Timeline>
  <Item when="PR 1" title="Shared refresh in the API client" />
  <Item when="PR 2" title="Remove the per-screen refreshes" />
</Timeline>

Investigating, hypotheses with evidence and the call tree:
<Card icon="search" title="Why users stay signed in after logout" badge="1 confirmed">
  <Card icon="bug" tone="bad" title="A refresh in flight writes the cookie back" meta="confirmed">
    <More>logout() cancels the refresh but doesn't wait for it.
      <Code file="src/auth/logout.ts" line="40" mark="42">
export function logout() {
  session.clear();
  refresh.cancel();
}
      </Code>
    </More>
  </Card>
  <Card icon="x" title="Cookie path mismatch" meta="ruled out" />
</Card>
<Tree>
  <Item icon="square-function" title="logout()" link="file:src/auth/logout.ts:40">
    <Item tone="bad" title="refresh.cancel()" link="file:src/auth/refresh.ts:88">Never awaited</Item>
    <Item title="router.push('/login')" meta="library" />
  </Item>
</Tree>`;

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };
const text = (t: string, isError = false): ToolResult => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError } : {}) });

/** The page patterns `page_guide` knows (guide/pages/<pattern>.md). */
export const PAGE_PATTERNS = ['decision', 'plan', 'explanation', 'review', 'report'] as const;

/** How long show_page waits for an open panel to render the page and measure it. */
export const LAYOUT_WAIT_MS = 8000;

const PAGE_DESCRIPTION = readFileSync(path.join(pagesGuideDir, 'base.md'), 'utf8').trim();

const GUIDE_DESCRIPTION = `Returns the guide for writing a page before you call show_page: the design rules, the kit's components, and the pattern for this kind of page with its skeleton (as text: copy it into your file and fill it in). Patterns: decision (choices the user makes), plan (work before it starts), explanation (how something works, an investigation's answer), review (findings on code or a document), report (what several tracks or tasks did). Call it once per page, before writing it. The design rules and components come only on the first call in a conversation; pass full: true when you no longer have them.`;

const EXPORT_DESCRIPTION = `Writes a standalone copy of a page to keep or share, such as a plan to commit in docs/: one HTML file that opens in any browser without Centurion (the kit inlined, <c-code> excerpts baked as the lines are now). The answers the user has given on the page go along as current choices a reader can still change; notes and earlier versions stay out. The copy is generated: to change it, edit the page and export again.`;

/** `show_visual`, `show_page`, `page_guide` and `export_page` (the `display` server's tools). Links are checked against that agent's experts and folders. */
export function displayTools(manager: Manager, agentId: string) {
  return [
  tool(
    'show_visual',
    DESCRIPTION,
    {
      title: z.string().optional().describe('A few words above the visual. Optional.'),
      markup: z.string().describe('The visual markup.'),
    },
    async (args) => {
      const parsed = parseVisual(args.markup);
      const errors = [...parsed.errors];
      const warnings = [...parsed.warnings];
      if (errors.length === 0) {
        const checked = await checkReferences(manager, agentId, parsed.nodes);
        errors.push(...checked.errors);
        warnings.push(...checked.warnings);
      }
      if (errors.length) {
        return text(`The visual was not shown. Fix these and call show_visual again:\n${formatIssues(errors)}`, true);
      }
      const notes = warnings.length ? `\nNotes (it was shown anyway):\n${formatIssues(warnings)}` : '';
      return text(`Shown to the user. Don't repeat its contents in your text; add only what it doesn't say.${notes}`);
    },
  ),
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
    'page_guide',
    GUIDE_DESCRIPTION,
    {
      pattern: z.enum(PAGE_PATTERNS).describe('The kind of page.'),
      task: z.string().describe('One line on what the page is for, such as "compare two caching options for the auth repo".'),
      full: z.boolean().optional().describe('Send the design rules and components again (after a summary, or in a subagent that never got them).'),
    },
    async (args) => text(await pageGuide(manager, agentId, args.pattern, args.task, args.full === true)),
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
 * `page_guide`: the design rules, the components and the pattern (the chat's own replacements first), and saved
 * components. The rules and components go out once per session (`Manager.pageGuideSent`), unless `full`.
 */
async function pageGuide(manager: Manager, agentId: string, pattern: string, task: string, full: boolean): Promise<string> {
  const { prompts, chat } = manager.pageFoldersOf(agentId);
  const read = async (name: string) => {
    for (const dir of [path.join(prompts, 'pages'), pagesGuideDir]) {
      try {
        return (await readFile(path.join(dir, `${name}.md`), 'utf8')).trim();
      } catch {
        // the next one
      }
    }
    return '';
  };
  const session = manager.get(agentId).sessionId;
  const general = full || !session || manager.pageGuideSent.get(agentId) !== session;
  const [design, components, body] = await Promise.all([general ? read('design') : '', general ? read('components') : '', read(pattern)]);
  if (general && session) manager.pageGuideSent.set(agentId, session);
  const saved = await savedComponents(chat);
  const kit = saved.length
    ? `# Saved components\n\nIn .centurion/pages/kit/ of the chat's folder. Reuse them when they fit (copy their markup, styles and script into the page):\n${saved.map((s) => `- ${s.file}${s.summary ? `: ${s.summary}` : ''}`).join('\n')}`
    : '# Saved components\n\nNone yet in .centurion/pages/kit/.';
  const intro = `The page is for: ${task.trim()}\nWrite it to .centurion/pages/<name>.html (unless the repo's instructions name another place), then call show_page.`;
  const again = general
    ? ''
    : "The design rules and the kit's components are the ones from your earlier page_guide call in this conversation, unchanged. If you no longer have them (after a summary, or in a subagent), call page_guide again with full: true.";
  return [intro, again, design, components, body, kit].filter(Boolean).join('\n\n---\n\n');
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
