import { randomBytes, randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { copyFile, lstat, mkdir, readdir, readFile, realpath, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { bakePage, wrapVisuals, type BakeResult, type PageAnswer } from './bake.js';
import { FileError, isInside, resolveInside, toPosix } from './confine.js';
import { mapPageDiagrams, type PageDiagram } from './pagemermaid.js';

/**
 * Pages (docs/pages-research.md 5): HTML files an agent writes and opens beside the chat with `show_page`.
 * - Versions: `show_page` keeps every shown version as `.versions/<name>.v<n>.html` next to the page.
 * - Serving: a second origin (another port on 127.0.0.1). A capability key per page and version grants reading
 *   only that page, never the API. Each response is one self-contained document: the kit is inlined, the Code and
 *   images of <c-visual> are baked from the agent's folder, and elements carry `data-c-line` source lines. The file
 *   on disk stays as written.
 * - Layout checks: after `show_page`, the tool waits briefly for an open panel to render the page and report what
 *   it measured.
 * - Export: a standalone copy of a page (`exportPage`), downloaded from the panel or written by `export_page`, with
 *   the answers the panel last reported for it.
 */

export type { PageAnswer } from './bake.js';

/** The largest page `show_page` accepts and the server serves. */
export const MAX_PAGE_BYTES = 600 * 1024;
export const VERSIONS_DIR = '.versions';

export type PageVersion = { n: number; mtime: number };

/** A problem the panel measured in the real render. */
export type LayoutIssue = { kind: 'overflow' | 'clipped' | 'overlap'; label: string; selector: string; line?: number; detail?: string };
/** One render's measurements. */
export type LayoutMeasure = { width: number; height: number; issues: LayoutIssue[] };
/** The panel's own render, and `narrow`: a second render at the usual panel width when the panel is wider. */
export type LayoutReport = LayoutMeasure & { narrow?: LayoutMeasure };

/** The width of the second render: about what the Page panel has next to a chat. */
export const NARROW_PAGE_WIDTH = 520;

/** The `page` event: an agent showed a page; open panels showing that agent open it, and one answers `request`. */
export type PageShown = { agentId: string; path: string; title: string | null; version: number; request: string };

/** A file and the folders its Code and images may be read from (the agent's roots, its own folder first). */
type Grant = { file: string; roots: string[]; page: string };

export function versionsDir(file: string): string {
  return path.join(path.dirname(file), VERSIONS_DIR);
}

function versionName(file: string, n: number): string {
  return `${path.basename(file, path.extname(file))}.v${n}.html`;
}

/** The kept versions of a page, oldest first. */
export async function listVersions(file: string): Promise<PageVersion[]> {
  const base = path.basename(file, path.extname(file));
  const pattern = new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.v(\\d+)\\.html$`);
  let names: string[];
  try {
    names = await readdir(versionsDir(file));
  } catch {
    return [];
  }
  const out: PageVersion[] = [];
  for (const name of names) {
    const m = pattern.exec(name);
    if (!m) continue;
    try {
      out.push({ n: Number(m[1]), mtime: (await stat(path.join(versionsDir(file), name))).mtimeMs });
    } catch {
      // gone meanwhile
    }
  }
  return out.sort((a, b) => a.n - b.n);
}

export function versionFile(file: string, n: number): string {
  return path.join(versionsDir(file), versionName(file, n));
}

/**
 * Records the page as shown: when it differs from the last kept version (or none is kept), it is copied to the
 * next `.versions/<name>.v<n>.html`. Returns the version number the file now is.
 */
export async function recordVersion(file: string): Promise<number> {
  const versions = await listVersions(file);
  const last = versions.at(-1);
  if (last) {
    const [now, kept] = await Promise.all([readFile(file), readFile(versionFile(file, last.n)).catch(() => null)]);
    if (kept && now.equals(kept)) return last.n;
  }
  const n = (last?.n ?? 0) + 1;
  await mkdir(versionsDir(file), { recursive: true });
  await copyFile(file, versionFile(file, n));
  return n;
}

/** The current file's version number: the last kept one when they are the same, else null (edited since). */
export async function currentVersion(file: string, versions: PageVersion[]): Promise<number | null> {
  const last = versions.at(-1);
  if (!last) return null;
  try {
    const [now, kept] = await Promise.all([readFile(file), readFile(versionFile(file, last.n))]);
    return now.equals(kept) ? last.n : null;
  } catch {
    return null;
  }
}

// ---------- source lines ----------

/**
 * Adds `data-c-line="n"` (the source line) to every element in the body, so notes can say where they are. Script,
 * style, textarea and template contents and comments are left alone.
 */
export function markLines(html: string): string {
  const body = /<body\b[^>]*>/i.exec(html);
  const start = body ? body.index + body[0].length : 0;
  let line = 1 + (html.slice(0, start).match(/\n/g)?.length ?? 0);
  let out = html.slice(0, start);
  const diagrams = new Map<number, string>();
  mapPageDiagrams(html, ({ open, body, close, offset }) => {
    const whole = open + body + close;
    diagrams.set(offset, whole);
    return whole;
  });
  const token = /<!--[\s\S]*?-->|<(script|style|textarea|template)\b[^>]*>[\s\S]*?<\/\1\s*>|<([a-zA-Z][\w-]*)(?=[\s/>])|[^<]+|</g;
  token.lastIndex = start;
  for (let m = token.exec(html); m; m = token.exec(html)) {
    const diagram = diagrams.get(m.index);
    const raw = diagram ?? m[0];
    if (diagram) token.lastIndex = m.index + raw.length;
    if (m[2] && !/^(html|head|body)$/i.test(m[2])) out += `${m[0]} data-c-line="${line}"${raw.slice(m[0].length)}`;
    else out += raw;
    for (let i = raw.indexOf('\n'); i >= 0; i = raw.indexOf('\n', i + 1)) line++;
  }
  return out;
}

// ---------- the document the panel loads ----------

const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  'media-src data: blob:',
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  // Also when the page is opened in its own tab: an opaque origin, scripts and forms only.
  'sandbox allow-scripts allow-forms',
].join('; ');

/** The page as the panel shows it: line marks, then the kit inlined and its visuals baked from the agent's roots. */
export async function servePage(file: string, roots: string[], options: { drawDiagrams?: boolean; diagrams?: ReadonlyMap<string, PageDiagram> } = {}): Promise<{ html: string; warnings: string[]; diagramKeys: string[] }> {
  const size = (await stat(file)).size;
  if (size > MAX_PAGE_BYTES) throw new FileError(413, `The page is larger than ${MAX_PAGE_BYTES / 1024} KB`);
  const source = await readFile(file, 'utf8');
  const baked = await bakePage(markLines(wrapVisuals(source)), { hosted: true, roots, ...options });
  // The same policy as a meta tag, for the panel's srcdoc frame (a meta CSP can't sandbox; the frame's attribute does).
  const meta = `<meta http-equiv="Content-Security-Policy" content="${CSP.split('; ').filter((d) => !d.startsWith('sandbox')).join('; ')}">\n`;
  const head = /<head\b[^>]*>(\s*<meta\b[^>]*\bcharset\b[^>]*>)?/i.exec(baked.html);
  const at = head ? head.index + head[0].length : 0;
  return { html: `${baked.html.slice(0, at)}\n${meta}${baked.html.slice(at)}`, warnings: baked.warnings, diagramKeys: baked.diagramKeys };
}

// ---------- the standalone copy (docs/visual-blocks-plan.md 3.10) ----------

/** The page (or one of its versions) as a file of its own: no bridge, no line marks, `answers` as current choices. */
export async function exportPage(file: string, roots: string[], answers: PageAnswer[] = [], diagrams?: ReadonlyMap<string, PageDiagram>): Promise<BakeResult> {
  if ((await stat(file)).size > MAX_PAGE_BYTES) throw new FileError(413, `The page is larger than ${MAX_PAGE_BYTES / 1024} KB`);
  return bakePage(await readFile(file, 'utf8'), { roots, answers, diagrams });
}

/**
 * Where `export_page` may write a copy: an .html path inside one of the roots (no link on the way leads out), and
 * not among the pages in a .centurion/pages/ folder. A relative path is relative to the first root.
 */
export async function exportTarget(roots: string[], to: string): Promise<{ file: string; exists: boolean }> {
  const file = path.resolve(roots[0], to);
  const root = roots.map((r) => path.resolve(r)).find((r) => isInside(r, file) && path.relative(r, file) !== '');
  if (!root) throw new FileError(403, `${to} is outside your folder${roots.length > 1 ? 's' : ''}.`);
  if (!/\.html$/i.test(file)) throw new FileError(400, `${to}: the copy is an .html file, so "to" must end in .html.`);
  const parts = path.relative(root, file).split(path.sep);
  // Windows reads "dir." as "dir" and "a:b" as a stream of "a".
  if (process.platform === 'win32' && parts.some((p) => p.includes(':') || /[. ]$/.test(p))) throw new FileError(400, `${to} is not a valid file path.`);

  // The deepest part that exists (a link counts, even one that leads nowhere) must resolve inside the root.
  let depth = parts.length;
  while (depth > 0 && !(await lstat(path.join(root, ...parts.slice(0, depth))).then(() => true, () => false))) depth--;
  let real: string;
  try {
    real = await realpath(await resolveInside(root, parts.slice(0, depth).join('/')));
  } catch (err) {
    if (err instanceof FileError && err.status === 403) throw new FileError(403, `${to} leads outside your folder through a link.`);
    throw new FileError(400, `${to}: it goes through a link that leads nowhere.`);
  }
  const exists = depth === parts.length;
  const found = await stat(real);
  if (exists && !found.isFile()) throw new FileError(400, `${to} is a folder, not a file.`);
  if (!exists && !found.isDirectory()) throw new FileError(400, `${to}: part of that path is a file, not a folder.`);
  const inPages = (p: string) => /(^|\/)\.centurion\/pages\//i.test(toPosix(p));
  if (inPages(file) || inPages(path.join(real, ...parts.slice(depth)))) {
    throw new FileError(400, `${to} is inside .centurion/pages/, where the pages themselves live. Keep a copy elsewhere, such as docs/.`);
  }
  return { file, exists };
}

// ---------- the second origin ----------

/** One file, however its path is written. */
function pageKey(file: string): string {
  const full = path.resolve(file);
  return process.platform === 'win32' ? full.toLowerCase() : full;
}

export class PageHost extends EventEmitter<{ shown: [PageShown] }> {
  private readonly grants = new Map<string, Grant>();
  private readonly keyOf = new Map<string, string>();
  private readonly waits = new Map<string, (report: LayoutReport) => void>();
  private readonly answers = new Map<string, PageAnswer[]>();
  private readonly diagrams = new Map<string, Map<string, PageDiagram>>();
  private server: http.Server | null = null;
  port = 0;
  /** How many UIs are connected (set by the API server); with none, nothing can render a page. */
  viewers: () => number = () => 0;

  /** Starts the pages origin. `port` 0 picks a free one. */
  listen(host: string, port: number): Promise<number> {
    if (this.server) return Promise.resolve(this.port);
    const server = http.createServer((req, res) => void this.handle(req, res));
    this.server = server;
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        const addr = server.address();
        this.port = typeof addr === 'object' && addr ? addr.port : port;
        resolve(this.port);
      });
    });
  }

  close(): void {
    this.server?.close();
    this.server = null;
  }

  /**
   * The answers a panel shows on a page. Only the browser holds them (the sandboxed frame has no storage of its
   * own), so the panel reports them here for the standalone copies; kept in memory until the manager stops.
   */
  keepAnswers(file: string, answers: PageAnswer[]): void {
    if (answers.length) this.answers.set(pageKey(file), answers);
    else this.answers.delete(pageKey(file));
  }

  answersFor(file: string): PageAnswer[] {
    return this.answers.get(pageKey(file)) ?? [];
  }

  keepDiagram(file: string, key: string, diagram: PageDiagram): void {
    const id = pageKey(file);
    let diagrams = this.diagrams.get(id);
    if (!diagrams) this.diagrams.set(id, diagrams = new Map());
    diagrams.set(key, diagram);
  }

  diagramsFor(file: string): ReadonlyMap<string, PageDiagram> | undefined {
    return this.diagrams.get(pageKey(file));
  }

  /** The capability key for one file (a page or one of its kept versions). */
  keyFor(file: string, roots: string[], page = file): string {
    const id = path.resolve(file);
    let key = this.keyOf.get(id);
    if (!key) {
      key = randomBytes(18).toString('base64url');
      this.keyOf.set(id, key);
    }
    this.grants.set(key, { file: id, roots, page });
    return key;
  }

  /** Announces a shown page and waits up to `ms` for a panel to report its layout; null when none did. */
  async show(shown: Omit<PageShown, 'request'>, ms: number): Promise<LayoutReport | null> {
    const request = randomUUID();
    const wait = this.viewers() > 0 && ms > 0
      ? new Promise<LayoutReport | null>((resolve) => {
          const timer = setTimeout(() => {
            this.waits.delete(request);
            resolve(null);
          }, ms);
          this.waits.set(request, (report) => {
            clearTimeout(timer);
            this.waits.delete(request);
            resolve(report);
          });
        })
      : Promise.resolve(null);
    this.emit('shown', { ...shown, request });
    return wait;
  }

  /** A panel's measurements for a `show` request. False when nobody waits for it (late, or answered already). */
  report(request: string, report: LayoutReport): boolean {
    const done = this.waits.get(request);
    if (!done) return false;
    done(report);
    return true;
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const m = /^\/p\/([A-Za-z0-9_-]{24})\/?$/.exec(url.pathname);
    const grant = m ? this.grants.get(m[1]) : undefined;
    const plain = { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' };
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !grant) {
      res.writeHead(404, plain).end('Not found');
      return;
    }
    try {
      if (!grant.roots.some((r) => isInside(path.resolve(r), grant.file))) throw new FileError(403, 'Outside the agent’s folders');
      const { html } = await servePage(grant.file, grant.roots, { diagrams: this.diagramsFor(grant.page) });
      res
        .writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'content-security-policy': CSP,
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'cache-control': 'no-store',
        })
        .end(req.method === 'HEAD' ? undefined : html);
    } catch (err) {
      const status = err instanceof FileError ? err.status : (err as NodeJS.ErrnoException).code === 'ENOENT' ? 404 : 500;
      res.writeHead(status, plain).end(err instanceof Error ? err.message : String(err));
    }
  }
}
