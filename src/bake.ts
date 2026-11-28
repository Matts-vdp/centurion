import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { resolveInside } from './confine.js';
import { IMAGE_EXTENSIONS } from './files.js';
import { packageRoot } from './paths.js';
import { mapPageDiagrams, type PageDiagram } from './pagemermaid.js';
import { blankVisuals, mapPageVisuals, pageVisualSource, wrapVisuals } from './pagevisual.js';
export { wrapVisuals } from './pagevisual.js';
import { parseVisual, walkVisual } from './visual.js';
import { findFile } from './visualcheck.js';
import { codeHtml, visualCodeKey } from './visualrender.js';

/**
 * The standalone copy of a page (docs/pages-research.md 5.4): one HTML file that opens in any browser without
 * Centurion, the repo or the network. The kit's stylesheet (with its fonts as data URIs) and kit.js are inlined,
 * <c-code> excerpts are baked to the lines as they are now, syntax highlighted like pasted
 * <pre><code class="language-…"> blocks, and the bridge and the highlighter are left out. A page with <c-visual>
 * elements also gets the visual renderer (kit/visual.js), and their Code elements their highlighted lines.
 */

/**
 * The page kit's folder: page.css, kit.js, bridge.js, fonts.json, fonts/ (copied by scripts/kit-fonts.mjs),
 * highlight.js (bundled by scripts/kit-highlight.mjs) and visual.js (bundled by scripts/kit-visual.mjs).
 */
export const kitDir = path.join(packageRoot, 'kit');

export interface BakeOptions {
  /** The folder <c-code file="…"> paths are relative to; they must resolve inside it. */
  root?: string;
  /** The agent's roots for served and exported pages, searched in order. */
  roots?: string[];
  /** Reads a <c-code> file instead of reading it inside `root`. */
  readFile?: (file: string) => Promise<string>;
  /** Another kit folder (tests). */
  kitDir?: string;
  /**
   * The copy the panel shows (docs/pages-research.md 5.3) instead of a standalone one: the highlighter goes in
   * before kit.js (for code a page's own script makes) and the bridge after it.
   */
  hosted?: boolean;
  /**
   * Answers the copy starts with, as kit.js's `answers()` returns them: written into the page as data, so its
   * decisions show them as current choices, still changeable.
   */
  answers?: PageAnswer[];
  /** The panel asks the app to draw these; tabs and standalone copies use the saved SVGs. */
  drawDiagrams?: boolean;
  diagrams?: ReadonlyMap<string, PageDiagram>;
}

/** One answer on a page: a decision's, or a page widget's (`text`). */
export interface PageAnswer {
  key: string;
  question: string;
  choices?: { key: string; title: string }[];
  other?: string | null;
  remarks?: Record<string, string>;
  text?: string;
}

export interface BakeResult {
  html: string;
  /** Referenced assets that could not be read. */
  warnings: string[];
  /** Diagrams left as source because there is no saved rendering. */
  undrawnDiagrams: number;
  /** Keys a panel may send through the page bridge. */
  diagramKeys: string[];
}

interface CodeSpec {
  lines?: string | null;
  mark?: string | null;
  links?: string | null;
}

interface KitHelpers {
  codeMarkup(file: string, text: string, spec: CodeSpec): string;
  highlight(text: string, lang: string): string | null;
  highlightCode(text: string, hint: { lang?: string; file?: string }): string | null;
}

type Kit = { css: string; js: string; helpers: KitHelpers; bridge: string; highlighter: string | null; visual: () => Promise<string> };

const cache = new Map<string, Promise<Kit>>();

/** The kit's inlined stylesheet and script, and kit.js's own helpers (run in a VM, so the markup has one source). */
function loadKit(dir: string): Promise<Kit> {
  let entry = cache.get(dir);
  if (!entry) {
    entry = (async () => {
      const [css, js, fontsJson, bridge] = await Promise.all([
        readFile(path.join(dir, 'page.css'), 'utf8'),
        readFile(path.join(dir, 'kit.js'), 'utf8'),
        readFile(path.join(dir, 'fonts.json'), 'utf8'),
        readFile(path.join(dir, 'bridge.js'), 'utf8'),
      ]);
      const bundle = path.join(dir, 'highlight.js');
      const highlighter = existsSync(bundle) ? await readFile(bundle, 'utf8') : null;
      const fonts = (JSON.parse(fontsJson) as { fonts: Record<string, string> }).fonts;
      const data = new Map<string, string>();
      for (const name of new Set([...css.matchAll(/url\(\s*['"]?fonts\/([^'")\s]+)['"]?\s*\)/g)].map((m) => m[1]))) {
        data.set(name, (await readFont(dir, name, fonts[name])).toString('base64'));
      }
      const inlined = css.replace(/url\(\s*['"]?fonts\/([^'")\s]+)['"]?\s*\)/g, (_, name: string) => `url(data:font/woff2;base64,${data.get(name)})`);
      const context: Record<string, unknown> = {};
      context.window = context;
      vm.createContext(context);
      await loadHighlighter(dir, context);
      vm.runInContext(js, context, { filename: path.join(dir, 'kit.js') });
      let visual: Promise<string> | null = null;
      return { css: inlined, js, helpers: context.CenturionKit as KitHelpers, bridge, highlighter, visual: () => (visual ??= loadVisual(dir)) };
    })();
    entry.catch(() => cache.delete(dir));
    cache.set(dir, entry);
  }
  return entry;
}

/**
 * Puts highlight.js in the kit's VM as `hljs`: kit/highlight.js, or straight from the highlight.js package in a
 * checkout that hasn't run `npm run build:kit`. Without either, code is baked without colours.
 */
async function loadHighlighter(dir: string, context: vm.Context): Promise<void> {
  const bundle = path.join(dir, 'highlight.js');
  if (existsSync(bundle)) {
    vm.runInContext(await readFile(bundle, 'utf8'), context, { filename: bundle });
    return;
  }
  try {
    const require = createRequire(path.join(packageRoot, 'package.json'));
    const hljs = require('highlight.js/lib/common');
    hljs.registerLanguage('dockerfile', require('highlight.js/lib/languages/dockerfile'));
    hljs.registerLanguage('powershell', require('highlight.js/lib/languages/powershell'));
    context.hljs = hljs;
  } catch {
    // No highlighter: the bake still works, in plain text.
  }
}

/**
 * kit/visual.js, the visual renderer for <c-visual>: the built bundle, or the same bundle made in memory with esbuild
 * in a checkout that hasn't run `npm run build:kit`.
 */
async function loadVisual(dir: string): Promise<string> {
  const bundle = path.join(dir, 'visual.js');
  if (existsSync(bundle)) return readFile(bundle, 'utf8');
  try {
    const { build } = await import('esbuild');
    const options = (await import(pathToFileURL(path.join(packageRoot, 'scripts', 'kit-visual-options.mjs')).href)) as {
      visualBundleOptions(root: string): Parameters<typeof build>[0];
    };
    const out = await build({ ...options.visualBundleOptions(packageRoot), write: false, logLevel: 'silent' });
    return out.outputFiles![0].text;
  } catch {
    throw new Error('The visual renderer is missing: run npm run build:kit');
  }
}

/** A font from kit/fonts/, or straight from @fontsource in a checkout that hasn't run `npm run build:kit`. */
async function readFont(dir: string, name: string, source: string | undefined): Promise<Buffer> {
  const copied = path.join(dir, 'fonts', name);
  if (existsSync(copied)) return readFile(copied);
  if (!source) throw new Error(`The kit's stylesheet names font ${name}, which kit/fonts.json doesn't list`);
  try {
    return await readFile(createRequire(path.join(packageRoot, 'package.json')).resolve(source));
  } catch {
    throw new Error(`Font ${name} is missing: run npm run build:kit`);
  }
}

/** Bakes `html` into a standalone page. */
export async function bakePage(html: string, options: BakeOptions = {}): Promise<BakeResult> {
  const kit = await loadKit(options.kitDir ?? kitDir);
  const problems: (string | null)[] = [];
  const roots = options.roots ?? (options.root ? [options.root] : []);
  const asset = async (file: string) => {
    const full = await findFile(roots, file);
    if (!full) throw new Error('no such file in the agent’s folders');
    if ((await stat(full)).size > 2_000_000) throw new Error('the file is too large');
    return full;
  };
  const read =
    options.readFile ??
    (async (file: string) => {
      if (options.roots) return readFile(await asset(file), 'utf8');
      if (!options.root) throw new Error('no folder to read it from');
      return readFile(await resolveInside(options.root, file), 'utf8');
    });

  let out = mapPageVisuals(wrapVisuals(html), ({ open, body, close }) => open + body + close, stripKit);

  // <c-code> to static lines. Excerpts are leaves, so a non-greedy match to the closing tag is enough.
  const codes = [...blankVisuals(out).matchAll(/<c-code\b([^>]*)>([\s\S]*?)<\/c-code\s*>/gi)];
  const baked = await Promise.all(
    codes.map(async (m, index) => {
      const attrs = parseAttrs(m[1]);
      if ('data-baked' in attrs) return out.slice(m.index, m.index + m[0].length);
      const file = attrs.file ?? '';
      const spec: CodeSpec = { lines: attrs.lines, mark: attrs.mark, links: attrs.links };
      let inner: string;
      try {
        if (!file) throw new Error('no file attribute');
        inner = kit.helpers.codeMarkup(file, await read(file), spec);
      } catch (err) {
        const why = err instanceof Error ? err.message : String(err);
        problems[index] = `<c-code file="${file}">: ${why}`;
        inner =
          `<div class="c-code-head" data-kit><code>${escapeHtml(file)}</code></div>` +
          `<div class="c-code-note" data-kit data-error>Could not read ${escapeHtml(file)}</div>`;
      }
      return `<c-code${m[1].replace(/\s*\/?\s*$/, '')} data-baked>${inner}</c-code>`;
    }),
  );
  for (const [i, m] of [...codes.entries()].reverse()) {
    out = out.slice(0, m.index) + baked[i] + out.slice(m.index + m[0].length);
  }

  // Pasted code with a language and plain text only (highlighted code has tags, so baking twice changes nothing).
  const highlightPasted = (html: string) => html.replace(/(<pre\b[^>]*>\s*<code\b([^>]*)>)([^<]*)(<\/code\s*>)/gi, (whole, open: string, attrs: string, text: string, close: string) => {
    const lang = /(?:^|\s)language-(\S+)/.exec(parseAttrs(attrs).class ?? '')?.[1];
    const lit = lang ? kit.helpers.highlight(decodeEntities(text), lang) : null;
    return lit == null ? whole : `${open}${lit}${close}`;
  });

  // <c-visual>: embed highlighted Code and file-backed Image elements for offline rendering.
  const visuals: Promise<{ html: string; warnings?: (string | null)[] }>[] = [];
  const images = new Map<string, Promise<string>>();
  const image = async (file: string) => {
    const full = await asset(file);
    const type = IMAGE_EXTENSIONS[path.extname(full).toLowerCase()];
    if (!type) throw new Error('unsupported image type');
    return `data:${type};base64,${(await readFile(full)).toString('base64')}`;
  };
  mapPageVisuals(out, ({ open, body, close }) => {
    const bakeVisual = async () => {
      const whole = open + body + close;
      // Already baked: keep the snapshot, even if its source files are gone.
      if (/<\/script\s*>\s*<script type="application\/json" data-c-code>/i.test(body)) return { html: whole };
      const { markup } = pageVisualSource(body);
      const data = { code: Object.create(null) as Record<string, string>, images: Object.create(null) as Record<string, string> };
      const jobs: Promise<string | null>[] = [];
      walkVisual(parseVisual(markup, { lenient: true, page: true }).nodes, (node) => {
        if (node.type === 'code') {
          jobs.push((async () => {
            let file: string | undefined;
            let warning: string | null = null;
            if (node.file && node.start !== undefined) {
              try { file = await read(node.file); }
              catch (err) { warning = `<Code file="${node.file}">: ${err instanceof Error ? err.message : String(err)}`; }
            }
            const lit = codeHtml(node, (value, hint) => kit.helpers.highlightCode(value, hint), file);
            if (lit != null) data.code[visualCodeKey(node)] = lit;
            return warning;
          })());
        }
        if (node.type === 'image') {
          const file = node.src.slice(5).trim();
          let reading = images.get(file);
          if (!reading) { reading = image(file); images.set(file, reading); }
          jobs.push(reading.then((url) => { data.images[file] = url; return null; },
            (err: Error) => `<Image src="${node.src}">: ${err.message}`));
        }
      });
      const warnings = await Promise.all(jobs);
      const json = JSON.stringify(data).replace(/</g, '\\u003c');
      return { html: `${open}${body}<script type="application/json" data-c-code>${json}</script>${close}`, warnings };
    };
    visuals.push(bakeVisual());
    return open + body + close;
  });
  const bakedVisuals = await Promise.all(visuals);
  let v = 0;
  out = mapPageVisuals(out, () => {
    const visual = bakedVisuals[v++];
    problems.push(...(visual.warnings ?? []));
    return visual.html;
  }, highlightPasted);

  let undrawnDiagrams = 0;
  const diagramKeys: string[] = [];
  out = mapPageDiagrams(out, ({ open, body, close, key }) => {
    if (options.drawDiagrams) {
      diagramKeys.push(key);
      return `${open.slice(0, -1)} data-c-mermaid-key="${key}">${body}${close}`;
    }
    const pair = options.diagrams?.get(key);
    if (!pair) {
      undrawnDiagrams++;
      return open + body + close;
    }
    const variant = (theme: keyof PageDiagram) => {
      const svg = pair[theme];
      const width = Number(/viewBox="[-\d.]+\s+[-\d.]+\s+([\d.]+)/.exec(svg)?.[1]) || 0;
      return `<div class="c-mermaid-viewport" data-c-mermaid-${theme} style="--natural:${Math.ceil(width)}px">${svg}</div>`;
    };
    return `<div${open.slice(4, -1)} data-c-mermaid data-note>${variant('light')}${variant('dark')}</div>`;
  });

  const script = (js: string) => `<script data-c-kit>\n${js.replace(/<\/(script)/gi, '<\\/$1')}\n</script>\n`;
  // Before kit.js. Every "<" is escaped, so no remark can end the element.
  const answers = options.answers?.length
    ? `<script type="application/json" data-c-kit data-c-answers>${JSON.stringify(options.answers).replace(/</g, '\\u003c')}</script>\n`
    : '';
  const inject =
    `<style data-c-kit>\n${kit.css}\n</style>\n` +
    answers +
    (options.hosted && kit.highlighter ? script(kit.highlighter) : '') +
    (visuals.length ? script(await kit.visual()) : '') +
    script(kit.js) +
    (options.hosted ? script(kit.bridge) : '');
  out = injectHead(out, inject);
  return { html: out, warnings: problems.filter((p): p is string => !!p), undrawnDiagrams, diagramKeys };
}

/** Removes the kit's links and scripts (a page that loads them itself, or one the server injected them into). */
function stripKit(html: string): string {
  return html
    .replace(/<(style|script)\b[^>]*\bdata-c-kit\b[^>]*>[\s\S]*?<\/\1\s*>\s*/gi, '')
    .replace(/<link\b[^>]*>\s*/gi, (tag) => (isKitRef(parseAttrs(tag.slice(5, -1)).href) || /\bdata-c-kit\b/i.test(tag) ? '' : tag))
    .replace(/<script\b([^>]*)>\s*<\/script\s*>\s*/gi, (tag, attrs: string) => {
      const a = parseAttrs(attrs);
      return isKitRef(a.src) || 'data-c-kit' in a || 'data-c-bridge' in a ? '' : tag;
    })
    .replace(/<meta\b[^>]*\bname\s*=\s*["']?c-root\b[^>]*>\s*/gi, '');
}

function isKitRef(url: string | null | undefined): boolean {
  return !!url && /(^|\/)kit\/(page\.css|highlight\.js|visual\.js|kit\.js|bridge\.js)([?#].*)?$/.test(url);
}

/** Puts `text` at the top of <head>, after a leading <meta charset> so the encoding stays in the first bytes. */
function injectHead(html: string, text: string): string {
  const head = /<head\b[^>]*>/i.exec(html);
  if (head) {
    let at = head.index + head[0].length;
    const charset = /^\s*<meta\b[^>]*\bcharset\b[^>]*>/i.exec(html.slice(at));
    if (charset) at += charset[0].length;
    return `${html.slice(0, at)}\n${text}${html.slice(at)}`;
  }
  const top = /<html\b[^>]*>/i.exec(html) ?? /<!doctype[^>]*>/i.exec(html);
  const at = top ? top.index + top[0].length : 0;
  return `${html.slice(0, at)}<head>\n${text}</head>${html.slice(at)}`;
}

function parseAttrs(source: string): Record<string, string | null> {
  const attrs: Record<string, string | null> = {};
  for (const m of source.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    const value = m[2] ?? m[3] ?? m[4];
    attrs[m[1].toLowerCase()] = value == null ? '' : decodeEntities(value);
  }
  return attrs;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[e] ?? _);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
}
