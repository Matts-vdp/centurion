/**
 * Text checks shared by show_page and fenced HTML blocks: the budget, the kit's tags and attributes, and
 * styles the design rules forbid. No DOM or Node dependencies so the transcript can check before mounting.
 */

import { mapPageVisuals, pageVisualSource } from './pagevisual.js';
import { parseVisual, walkVisual, type VisualNode } from './visual.js';

/** The kit's elements. */
export const KIT_TAGS = ['c-contents', 'c-visual'];

/** Tags the kit had and no longer draws, with what to use instead. */
const REMOVED_TAGS: Record<string, string> = {
  'c-decision': 'put the question in <c-visual> as an <Ask> with a <Choice> per option.',
  'c-option': 'an option is a <Choice> in an <Ask> inside <c-visual>.',
  'c-fact': 'say it in the <Choice> text, or as Card rows inside the <Choice>.',
  'c-sketch': 'put a Card or a Code excerpt inside the <Choice>, or draw your own SVG beside the question.',
  'c-steps': 'use <Steps> inside <c-visual>.',
  'c-step': 'a caption is a <Step> in <Steps>, inside <c-visual>.',
  'c-linked': 'use <Linked> inside <c-visual>.',
  'c-code': 'use <Code file="…" line="…"> with the lines in it, inside <c-visual>.',
};

/** Classes the kit styled and no longer does, with what to use instead. */
const REMOVED_CLASSES: Record<string, string> = {
  'c-lede': 'drop the class. The first paragraph after the <h1> is styled as the lede.',
  'c-facts': 'a claim with its evidence is a Card row (a nested <Card> in <c-visual>: the claim as the title, the evidence as the text); a plain <dl> is for short attributes.',
  'c-risks': 'a risk is a Card row with tone="warn" in <c-visual>, with what you would do about it as the text.',
  'c-compare': 'use a plain <table>, with <ins> around what changed and <del> around what goes.',
  'c-assume': 'use <Assumes> with an <Assume> per line, inside <c-visual>.',
  'c-state': 'use <State state="done">Done</State> inside <c-visual>; a <c-visual> holding only a State sits inline, such as in a table cell.',
};

export const PAGE_BUDGET = {
  /** Running text before something else (a list, a table, a picture, code, a choice). The guide says about 60. */
  runWords: 90,
  sentences: 3,
  /** Prose on the whole page. The guide says about 500. */
  pageWords: 650,
  listItems: 7,
  tableRows: 12,
  options: 4,
  /** A value in a <dl>: past about a line, or a second sentence, it isn't a short attribute. */
  valueChars: 80,
};

export type PageIssue = { line: number; message: string };

type CheckOptions = {
  /** Tags the page may use besides the kit's (saved components in `.centurion/pages/kit/`). */
  extraTags?: string[];
  inline?: boolean;
  onVisual?: (nodes: VisualNode[], first: number) => void;
};

export const MAX_HTML_BLOCK_BYTES = 64 * 1024;

export function htmlBlockTooLarge(source: string): boolean {
  return source.length > MAX_HTML_BLOCK_BYTES || new TextEncoder().encode(source).length > MAX_HTML_BLOCK_BYTES;
}

export function checkHtmlBlock(source: string): PageIssue[] {
  if (htmlBlockTooLarge(source)) return [{ line: 1, message: `An HTML block can be at most ${MAX_HTML_BLOCK_BYTES / 1024} KiB. Cut the source or split the figure.` }];
  return checkPageText(source, { inline: true });
}

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
/** Elements whose text is not running prose. */
const NOT_PROSE = new Set(['ul', 'ol', 'dl', 'table', 'pre', 'code', 'svg', 'figure', 'c-visual', 'details', 'button', 'label', 'select', 'nav', 'kbd', 'figcaption', 'caption', 'math']);
/** Elements that count as "something else" between runs of prose. */
const BREAKS = new Set(['ul', 'ol', 'dl', 'table', 'pre', 'svg', 'img', 'figure', 'canvas', 'c-visual', 'details', 'h1', 'h2', 'h3', 'h4', 'hr', 'form', 'video']);

type Tag = { name: string; attrs: string; line: number; close: boolean; self: boolean };
/** An open element. `long`: a <dl> already told about a long value. */
type Open = { name: string; line: number; attrs: string; items: number; rows: number; text: string; long?: boolean };

/** The page's warnings, by line. */
export function checkPageText(html: string, options: CheckOptions = {}): PageIssue[] {
  const issues: PageIssue[] = [];
  const add = (line: number, message: string) => issues.push({ line, message });
  const lineAt = lineIndex(html);
  const questionKeys = new Map<string, number[]>();
  // The page's questions and the elements that show their options, matched at the end.
  const asks = new Map<string, string[]>();
  const shownChoices: { value: string; line: number }[] = [];
  const question = (key: string, line: number) => {
    const lines = questionKeys.get(key) ?? [];
    lines.push(line);
    questionKeys.set(key, lines);
  };
  // Blank the visual markup for the HTML checks, keeping line numbers.
  html = mapPageVisuals(html, ({ open, body, close, offset }) => {
    const line = lineAt(offset);
    if (!close) add(line, '<c-visual> needs a closing </c-visual>.');
    const source = pageVisualSource(body);
    const first = lineAt(offset + open.length + source.offset);
    const parsed = parseVisual(source.markup, { page: true });
    for (const issue of [...parsed.errors, ...parsed.warnings]) add(first + issue.line - 1, issue.message);
    walkVisual(parsed.nodes, (node) => {
      if ('choice' in node && node.choice) shownChoices.push({ value: node.choice, line: first + node.line - 1 });
      if (node.type !== 'ask') return;
      asks.set(node.key, node.children.map((c) => c.key));
      const at = first + node.line - 1;
      if (options.inline) add(at, 'Put <Ask> in a visual block so the user can send their answer.');
      question(node.key, at);
      if (node.children.length > PAGE_BUDGET.options) add(at, `<Ask> with ${node.children.length} options; group them or split the question past about ${PAGE_BUDGET.options}.`);
    });
    options.onVisual?.(parsed.nodes, first);
    return open + body.replace(/[^\r\n]/g, ' ') + close;
  });
  const known = new Set([...KIT_TAGS, ...(options.extraTags ?? []).map((t) => t.toLowerCase())]);
  const told = new Set<string>(); // removed tags and classes: each is named once

  // ---------- CSS: <style> blocks and style="" attributes ----------
  const css: { text: string; line: number }[] = [];
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)) {
    if (!options.inline && /\bdata-c-kit\b/i.test(m[0].slice(0, m[0].indexOf('>')))) continue;
    css.push({ text: m[1], line: lineAt(m.index! + m[0].indexOf('>') + 1) });
  }
  for (const m of html.matchAll(/\sstyle\s*=\s*("([^"]*)"|'([^']*)')/gi)) css.push({ text: m[2] ?? m[3] ?? '', line: lineAt(m.index!) });
  checkCss(css, add);

  // ---------- External resources: the page runs offline, in a frame with no network ----------
  for (const m of html.matchAll(/<(script|link|img|iframe)\b[^>]*\b(src|href)\s*=\s*["']?(https?:)?\/\//gi)) {
    add(lineAt(m.index!), `<${m[1].toLowerCase()}> loads from the network, which pages can't reach. Inline what you need; the kit has the fonts, styles and highlighter.`);
  }
  for (const m of html.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']?(?!data:|https?:|\/\/)([^"'\s>]+)/gi)) {
    add(lineAt(m.index!), `<img src="${m[1]}">: files next to the page don't load in the panel. Draw it as inline SVG, or use a data: URI.`);
  }
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi)) {
    if (/(^|\/)kit\/(kit|bridge|highlight|visual)\.js/.test(m[1]) || /^(https?:)?\/\//.test(m[1])) continue;
    add(lineAt(m.index!), `<script src="${m[1]}">: linked scripts don't load in the panel. Put the script inline.`);
  }
  for (const m of html.matchAll(/<link\b[^>]*\brel\s*=\s*["']?stylesheet[^>]*>/gi)) {
    const href = /\bhref\s*=\s*["']?([^"'\s>]+)/i.exec(m[0])?.[1] ?? '';
    if (/(^|\/)kit\/page\.css/.test(href) || /^(https?:)?\/\//.test(href)) continue;
    add(lineAt(m.index!), `<link href="${href}">: linked stylesheets don't load in the panel. Put the styles in a <style> block.`);
  }

  // ---------- Structure: walk the body's tags and text ----------
  const bodyAt = /<body\b[^>]*>/i.exec(html);
  const start = bodyAt ? bodyAt.index + bodyAt[0].length : 0;
  if (!options.inline) {
    if (!/<title\b[^>]*>\s*\S/i.test(html)) add(1, 'No <title>: the panel and the tab show it.');
    if (!/<h1\b/i.test(html)) add(1, 'No <h1>: the first screen should name what the page is about.');
  }

  const stack: Open[] = [];
  let runWords = 0;
  let runLine = 0;
  let runWarned = false;
  let pageWords = 0;
  let firstEmoji = 0;
  const inside = (names: Set<string>) => stack.some((s) => names.has(s.name));
  const breakRun = () => {
    runWords = 0;
    runWarned = false;
  };

  const token = /<!--[\s\S]*?-->|<(script|style|textarea|template)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?([a-zA-Z][\w-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>|[^<]+|</g;
  token.lastIndex = start;
  for (let m = token.exec(html); m; m = token.exec(html)) {
    const raw = m[0];
    const line = lineAt(m.index);
    if (raw.startsWith('<!--') || m[1]) continue;
    if (m[2]) {
      const tag: Tag = { name: m[2].toLowerCase(), attrs: m[3] ?? '', line, close: raw.startsWith('</'), self: m[4] === '/' };
      if (tag.name === 'body' || tag.name === 'html') continue;
      if (tag.close) {
        const at = findLast(stack, tag.name);
        if (at < 0) continue;
        while (stack.length > at) closeEl(stack.pop()!, stack, add);
        if (BREAKS.has(tag.name)) breakRun();
        continue;
      }
      openTag(tag, known, told, add);
      if (options.inline && tag.name === 'c-contents') add(line, '<c-contents> belongs on a page. Keep the figure short and put the reading order in the reply.');
      if (tag.name === 'li' && stack.length) {
        const list = findLastOf(stack, ['ul', 'ol']);
        if (list) list.items++;
      }
      if (tag.name === 'tr') {
        const table = findLastOf(stack, ['table']);
        if (table) table.rows++;
      }
      if (BREAKS.has(tag.name)) breakRun();
      if (VOID.has(tag.name) || tag.self) continue;
      // An unclosed <p> or <li> closes at its next sibling, and a <dt> or <dd> at the next of either.
      const top = stack.at(-1)?.name;
      const sibling = tag.name === 'p' || tag.name === 'li' ? top === tag.name : (tag.name === 'dt' || tag.name === 'dd') && (top === 'dt' || top === 'dd');
      if (sibling) closeEl(stack.pop()!, stack, add);
      stack.push({ name: tag.name, line, attrs: tag.attrs, items: 0, rows: 0, text: '' });
      continue;
    }
    // Text.
    const text = decode(raw);
    if (!text.trim()) continue;
    // Emoji drawn as pictures only: text symbols such as ★, ✓ or → stay allowed unless U+FE0F asks for the emoji form.
    if (!firstEmoji && /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u.test(text)) firstEmoji = line;
    const p = findLastOf(stack, ['p']);
    if (p) p.text += text;
    const value = findLastOf(stack, ['dd']);
    if (value) value.text += text;
    if (inside(NOT_PROSE) || stack.some((s) => s.name.startsWith('c-'))) continue;
    const words = countWords(text);
    if (!words) continue;
    if (!runWords) runLine = line;
    runWords += words;
    pageWords += words;
    if (runWords > PAGE_BUDGET.runWords && !runWarned) {
      runWarned = true;
      add(runLine, `About ${roundTo(runWords)} words of running text in a row. Keep it to about 60 before something else: a list, a table, a picture, code or a choice. Cut first.`);
    }
  }
  while (stack.length) closeEl(stack.pop()!, stack, add);
  if (pageWords > PAGE_BUDGET.pageWords) add(1, `About ${roundTo(pageWords)} words of prose on the page; the budget is about 500. Cut what the reader doesn't need to decide or understand.`);
  if (firstEmoji) add(firstEmoji, 'Emoji in the text. Use words, or the kit\'s hues and your own SVG marks.');

  for (const m of html.matchAll(/\sdata-choice\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi)) {
    const value = (m[2] ?? m[3] ?? m[4] ?? '').trim();
    if (options.inline) add(lineAt(m.index!), `data-choice works on pages; in a reply, put each option's content in its <Choice>, or use choice="key" in the visual block with the Ask.`);
    else shownChoices.push({ value, line: lineAt(m.index!) });
  }
  for (const { value, line } of shownChoices) {
    const at = value.indexOf(':');
    const ask = at > 0 ? asks.get(value.slice(0, at)) : undefined;
    if (at <= 0) add(line, `data-choice="${value}" needs the question and the option: data-choice="ask:key".`);
    else if (!ask) add(line, `"${value}" shows an option of <Ask key="${value.slice(0, at)}">, which this page doesn't have.`);
    else if (!ask.includes(value.slice(at + 1))) add(line, `"${value}": <Ask key="${value.slice(0, at)}"> has no <Choice key="${value.slice(at + 1)}">.`);
  }

  for (const [key, lines] of questionKeys) {
    for (const line of lines.sort((a, b) => a - b).slice(1)) add(line, `Duplicate question key "${key}" on this page.`);
  }
  return sortPageIssues(issues);
}

function openTag(tag: Tag, known: Set<string>, told: Set<string>, add: (line: number, message: string) => void): void {
  const once = (what: string, message: string) => {
    if (told.has(what)) return;
    told.add(what);
    add(tag.line, message);
  };
  // A saved component of the same name is the page's own.
  if (!known.has(tag.name)) {
    if (Object.hasOwn(REMOVED_TAGS, tag.name)) once(tag.name, `<${tag.name}> is gone, so nothing draws it: ${REMOVED_TAGS[tag.name]}`);
    else if (tag.name.startsWith('c-')) {
      add(tag.line, `<${tag.name}> is not a kit component (the kit has ${KIT_TAGS.map((t) => `<${t}>`).join(', ')}). Use your own element and class, without the c- prefix.`);
    }
  }
  for (const name of classesOf(tag.attrs)) {
    if (Object.hasOwn(REMOVED_CLASSES, name)) once(`.${name}`, `${tag.name}.${name} is gone, so nothing styles it: ${REMOVED_CLASSES[name]}`);
  }
  if (tag.name === 'details' && /(^|\s)open(\s|=|$)/i.test(tag.attrs)) add(tag.line, '<details open>: a fold that starts open is just more text. Leave it closed, or unfold it into the page.');
  if ((tag.name === 'input' || tag.name === 'option') && /(^|\s)(checked|selected)(\s|=|$)/i.test(tag.attrs)) {
    add(tag.line, `<${tag.name}> starts ${tag.name === 'input' ? 'checked' : 'selected'}: nothing is preselected on a page; mark a recommendation with a label.`);
  }
}

function closeEl(el: Open, parents: Open[], add: (line: number, message: string) => void): void {
  if ((el.name === 'ul' || el.name === 'ol') && el.items > PAGE_BUDGET.listItems) {
    add(el.line, `A list of ${el.items} items; group them past ${PAGE_BUDGET.listItems}.`);
  }
  if (el.name === 'table' && el.rows > PAGE_BUDGET.tableRows + 1) {
    add(el.line, `A table of ${el.rows} rows; split it or fold the rest past about ${PAGE_BUDGET.tableRows}, with a summary above.`);
  }
  if (el.name === 'dd') checkValue(el, findLastOf(parents, ['dl']), add);
  if (el.name === 'p') {
    const sentences = (el.text.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+(\s|$)/g) ?? []).length;
    if (sentences > PAGE_BUDGET.sentences) add(el.line, `A paragraph of ${sentences} sentences; keep it to ${PAGE_BUDGET.sentences}, or turn it into a list.`);
  }
}

function checkCss(blocks: { text: string; line: number }[], add: (line: number, message: string) => void): void {
  let colours = 0;
  let colourLine = 0;
  for (const block of blocks) {
    const text = block.text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
    const lineOf = (index: number) => block.line + (text.slice(0, index).match(/\n/g)?.length ?? 0);
    for (const m of text.matchAll(/border-(left|inline-start)\s*:\s*([^;}]*)/gi)) {
      if (/^\s*(none|0|0px|hidden)\s*(!important)?\s*$/i.test(m[2])) continue;
      add(lineOf(m.index!), `border-${m[1]}: a coloured left edge is the look pages avoid. Separate blocks with space, a heading or a hairline under them.`);
    }
    for (const m of text.matchAll(/border-(left|inline-start)-width\s*:\s*([^;}]*)/gi)) {
      if (!/^\s*0/.test(m[2])) add(lineOf(m.index!), `border-${m[1]}-width: no coloured left edges on a page.`);
    }
    for (const m of text.matchAll(/text-transform\s*:\s*uppercase/gi)) add(lineOf(m.index!), 'text-transform: uppercase: no uppercase labels or eyebrows. Sentence case reads faster.');
    for (const m of text.matchAll(/letter-spacing\s*:\s*([\d.]+)(em|px|rem)/gi)) {
      const v = Number(m[1]);
      if ((m[2] === 'px' && v >= 0.8) || (m[2] !== 'px' && v >= 0.04)) add(lineOf(m.index!), 'letter-spacing: spaced-out labels are the look pages avoid.');
    }
    for (const m of text.matchAll(/(linear|radial|conic)-gradient\s*\(/gi)) add(lineOf(m.index!), `${m[1]}-gradient: no gradients. Use flat token colours.`);
    for (const m of text.matchAll(/backdrop-filter\s*:/gi)) add(lineOf(m.index!), 'backdrop-filter: no glass effects.');
    for (const m of text.matchAll(/text-shadow\s*:\s*(?!none)/gi)) add(lineOf(m.index!), 'text-shadow: no glows.');
    for (const m of text.matchAll(/@import\b/gi)) add(lineOf(m.index!), '@import: nothing loads from outside the page.');
    // Colours written out instead of the tokens (custom property definitions excepted).
    for (const decl of text.matchAll(/(^|[;{\s])([a-z-]+)\s*:\s*([^;}]*)/gi)) {
      if (decl[2].startsWith('--')) continue;
      if (/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|lab|lch)\s*\(/i.test(decl[3].replace(/var\([^)]*\)/g, ''))) {
        if (!colours) colourLine = lineOf(decl.index!);
        colours++;
      }
    }
  }
  if (colours) add(colourLine, `${colours} colour${colours > 1 ? 's' : ''} written out instead of the tokens (var(--text), var(--accent), var(--hue-fg)…). Colours on a page carry meaning: state, action or identity.`);
}

/** Prose in a label and value grid reads badly: one warning per <dl>, at its first long value. */
function checkValue(dd: Open, dl: Open | undefined, add: (line: number, message: string) => void): void {
  // A removed class on the list already says what to do.
  if (!dl || dl.long || classesOf(dl.attrs).some((c) => Object.hasOwn(REMOVED_CLASSES, c))) return;
  const text = dd.text.replace(/\s+/g, ' ').trim();
  const sentences = /[.!?]["'”’)]?\s+["'“‘(]?\p{Lu}/u.test(text);
  if (text.length <= PAGE_BUDGET.valueChars && !sentences) return;
  dl.long = true;
  const found = sentences ? 'of more than one sentence' : `of about ${roundTo(text.length)} characters`;
  add(dd.line, `A <dl> value ${found}: a label and value list is for short attributes (a branch, a duration, a limit). Anything with an argument is a Card row in <c-visual>: the claim as the title, its evidence as the text.`);
}

// ---------- small helpers ----------

function classesOf(attrs: string): string[] {
  return attr(attrs, 'class')?.split(/\s+/).filter(Boolean) ?? [];
}

function lineIndex(text: string): (index: number) => number {
  const starts = [0];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return (index) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= index) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
}

export function attr(attrs: string, name: string): string | null {
  const m = new RegExp(`(?:^|\\s)${name}\\s*(?:=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+)))?(?=\\s|$)`, 'i').exec(attrs);
  if (!m) return null;
  return m[1] ?? m[2] ?? m[3] ?? '';
}

function findLast<T extends { name: string }>(stack: T[], name: string): number {
  for (let i = stack.length - 1; i >= 0; i--) if (stack[i].name === name) return i;
  return -1;
}

function findLastOf<T extends { name: string }>(stack: T[], names: string[]): T | undefined {
  for (let i = stack.length - 1; i >= 0; i--) if (names.includes(stack[i].name)) return stack[i];
  return undefined;
}

function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function roundTo(n: number): number {
  return Math.round(n / 10) * 10;
}

function decode(s: string): string {
  return s.replace(/&nbsp;/g, ' ').replace(/&[a-z]+;|&#\d+;/gi, 'x');
}

export function sortPageIssues(issues: PageIssue[]): PageIssue[] {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const k = `${i.line}\n${i.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).sort((a, b) => a.line - b.line);
}

export function formatPageIssues(issues: PageIssue[]): string {
  return issues.map((i) => `- line ${i.line}: ${i.message}`).join('\n');
}
