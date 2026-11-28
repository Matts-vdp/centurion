/**
 * The one renderer of visual blocks (docs/visual-blocks-plan.md 3.4): framework-free DOM code that turns visual markup
 * (src/visual.ts) into a figure, styled by src/visual.css. The transcript mounts it (ui/src/Visual.tsx) and pages
 * draw their <c-visual> elements with it (kit/visual.js, bundled by scripts/kit-visual.mjs). Like the parser it has no
 * Node dependencies, and it only touches the DOM when called, so the bake can use its pure helpers (`codeHtml`).
 *
 * What the renderer can't know comes from its host (`VisualHost`): how a link reads and where it goes, syntax
 * highlighting, a file's text (to highlight an excerpt with the lines above it) and an image's URL. What the reader
 * does leaves as events (`VisualEvent`): links, card chips and inline answers.
 */
import { dedent, parseVisual, splitFileLink, type VisualAsk, type VisualAssumes, type VisualBars, type VisualCard, type VisualCode, type VisualContainer, type VisualIcon, type VisualImage, type VisualInline, type VisualItem, type VisualLinked, type VisualMore, type VisualNode, type VisualState, type VisualSteps, type VisualTimeline, type VisualTone, type VisualTree } from './visual.js';
import { VISUAL_ICON_SVG } from './visualicons.js';

/** How a link reads: the text of a quiet location chip, a tooltip, and for web links the address. */
export interface VisualLinkInfo {
  label: string;
  title: string;
  /** A web address, drawn as a real link that opens a new tab unless the host handles the event. */
  href?: string;
}

export type VisualEvent =
  | { type: 'link'; link: string }
  | { type: 'chip'; title: string }
  | { type: 'answer'; key: string; choices: string[]; text: string; other?: boolean; remarks?: Record<string, string> }
  | { type: 'edit-answer'; key: string };

export type VisualQuestionState = { mode: 'open' | 'answered' | 'chat' | 'dropped'; choices: string[]; text: string; other?: boolean; remarks?: Record<string, string> };

export interface VisualHost {
  /** How a link reads; null draws it as plain text (an expert that isn't there, a file the page can't open). */
  describeLink?(link: string): VisualLinkInfo | null;
  /** Handles an event. Return true when handled: a web link's own navigation is then cancelled. */
  onEvent?(event: VisualEvent): boolean | void;
  cardChips?: boolean;
  /** Current question state. An unregistered question is a read-only figure. */
  question?(key: string): VisualQuestionState | undefined;
  /** The transcript footer uses a stable link to each Ask. */
  questionAnchor?(key: string): string | undefined;
  /** Registers a page question and its heading for answers and the table of contents. */
  pageQuestion?(ask: VisualAsk, heading: HTMLElement): void;
  /** Highlighted HTML for code in a language (`lang`, else the file's), or null for plain text. */
  highlight?(text: string, hint: { lang?: string; file?: string }): string | null;
  /** HTML for a Code element's lines, made ahead of time (a baked page); wins over highlighting. */
  codeHtml?(code: VisualCode): string | null;
  /** A file's text, relative to the agent's folder, so an excerpt is highlighted with the lines above it. */
  loadFile?(path: string): Promise<string>;
  /** The URL of an image (a path in the agent's folder), or null when it can't be shown. */
  imageUrl?(path: string): Promise<string | null> | string | null;
}

export interface VisualOptions {
  /** A title line above the visual (old show_visual calls). */
  title?: string;
  /**
   * A ```visual block (or a page's <c-visual>): parsed leniently and drawn as far as it can be, with "Couldn't draw
   * part of this" and the Source toggle. Without it (an old show_visual call) a broken visual shows its source.
   */
  block?: boolean;
  /** The block's turn still runs: a broken block shows "Drawing…", since the Stop hook's fix may still replace it. */
  live?: boolean;
  host?: VisualHost;
  /** The document to build in (tests); else the global one. */
  document?: Document;
}

/** Icons that give a tone a shape, so state never rests on colour alone. */
const TONE_ICON: Partial<Record<VisualTone, VisualIcon>> = {
  ok: 'circle-check',
  bad: 'circle-x',
  warn: 'triangle-alert',
  running: 'loader',
};

/** An identity hue (0–5) from a name: the same hash as nameHue in ui/src/status.ts and repoHue in kit.js. */
export function nameHue(name: string): number {
  let h = 0;
  for (const c of name.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 6;
}

// ---------- pure helpers (also used by the bake) ----------

/** Splits highlighted HTML into lines, closing the spans open at each line end and reopening them on the next. */
export function splitHighlighted(html: string): string[] {
  const lines: string[] = [];
  const open: string[] = [];
  let line = '';
  for (const part of html.split(/(<[^>]+>)/)) {
    if (part.startsWith('</')) {
      open.pop();
      line += part;
    } else if (part.startsWith('<')) {
      open.push(part);
      line += part;
    } else {
      const pieces = part.split('\n');
      line += pieces[0];
      for (const piece of pieces.slice(1)) {
        lines.push(line + '</span>'.repeat(open.length));
        line = open.join('') + piece;
      }
    }
  }
  lines.push(line);
  return lines;
}

/** Removes the first `count` spaces of a highlighted line's text, keeping its tags. */
function dedentHtml(html: string, count: number): string {
  let out = '';
  let i = 0;
  while (i < html.length && count > 0) {
    if (html[i] === '<') {
      const end = html.indexOf('>', i);
      out += html.slice(i, end + 1);
      i = end + 1;
    } else if (html[i] === ' ') {
      i++;
      count--;
    } else break;
  }
  return out + html.slice(i);
}

/**
 * Highlighted HTML for a Code element. With the file's text, and when the file still has the excerpt at its line,
 * the whole file is highlighted and the excerpt's lines cut out, so a comment or string that starts above the
 * excerpt keeps its colour; otherwise the excerpt alone. Null for plain text (a diff, or no known language).
 */
export function codeHtml(code: VisualCode, highlight: VisualHost['highlight'], fileText?: string | null): string | null {
  if (!highlight || code.lang === 'diff') return null;
  const hint = { lang: code.lang, file: code.file };
  if (fileText != null && code.start !== undefined) {
    const all = fileText.replace(/\r\n?/g, '\n').split('\n');
    const count = code.code.split('\n').length;
    const lines = all.slice(code.start - 1, code.start - 1 + count);
    if (lines.length === count && !lines.some((l) => l.includes('\t')) && dedent(lines.join('\n')) === code.code) {
      const lit = highlight(all.join('\n'), hint);
      const split = lit == null ? null : splitHighlighted(lit);
      if (split && split.length === all.length) {
        const pad = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length));
        return split
          .slice(code.start - 1, code.start - 1 + count)
          .map((l) => dedentHtml(l, Number.isFinite(pad) ? pad : 0).replace(/\s+((?:<\/span>)*)$/, '$1'))
          .join('\n');
      }
    }
  }
  return highlight(code.code, hint);
}

/** Baked highlight data distinguishes Code elements that share a markup line. */
export function visualCodeKey(code: VisualCode): string {
  return JSON.stringify([code.line, code.file, code.start, code.lang, code.code]);
}

/** A file path's last part. */
function baseName(p: string): string {
  return p.replace(/\\/g, '/').split('/').filter(Boolean).at(-1) ?? p;
}

/** How a link reads when the host doesn't say: web links by host name, files by name and line, experts by name. */
export function defaultLinkInfo(link: string): VisualLinkInfo | null {
  if (/^https?:\/\//.test(link)) {
    let host = link;
    try {
      host = new URL(link).hostname;
    } catch {
      // keep the whole link
    }
    return { label: host, title: link, href: link };
  }
  if (link.startsWith('file:')) {
    const { path, line } = splitFileLink(link);
    const name = baseName(path);
    return { label: line ? `${name}:${line}` : name, title: `${path}${line ? `:${line}` : ''}` };
  }
  if (link.startsWith('expert:')) {
    const name = link.slice(7).trim();
    return name ? { label: name, title: `Open ${name}` } : null;
  }
  return null;
}

// ---------- the DOM ----------

type Child = Node | string | null | undefined | false;

/** Everything a drawing function needs: the document, the host and the link helpers. */
class Ctx {
  readonly questions: (() => void)[] = [];
  /** The figure's body while it is drawn: where an Ask looks for the elements that show its options. */
  root: ParentNode | null = null;

  constructor(
    readonly doc: Document,
    readonly host: VisualHost,
  ) {}

  h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | number | boolean | null | undefined> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
    const node = this.doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = String(v);
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids) if (kid != null && kid !== false) node.append(kid);
    return node;
  }

  /** An SVG from markup (icons, the arrow head), parsed by the HTML parser so it lands in the SVG namespace. */
  svg(markup: string): Element {
    const t = this.doc.createElement('div');
    t.innerHTML = markup;
    return t.firstElementChild!;
  }

  /** A lucide icon, as lucide-react draws it. */
  icon(name: string, size: number, cls = ''): Element {
    return this.svg(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-${name}${cls ? ` ${cls}` : ''}" aria-hidden="true">${VISUAL_ICON_SVG[name] ?? ''}</svg>`,
    );
  }

  chevron(open: boolean, cls: string, size = 14): Element {
    return this.icon('chevron-right', size, `chevron-icon${open ? ' open' : ''} ${cls}`);
  }

  link(link: string | undefined): VisualLinkInfo | null {
    if (!link) return null;
    return this.host.describeLink ? this.host.describeLink(link) : defaultLinkInfo(link);
  }

  /** Follows a link: the host's event, else a web link opens in a new tab. */
  follow(link: string, info: VisualLinkInfo): void {
    if (this.host.onEvent?.({ type: 'link', link })) return;
    if (info.href) this.doc.defaultView?.open(info.href, '_blank', 'noopener,noreferrer');
  }

  /** Plain text with `code` spans. */
  inline(text: string): Node[] {
    const out: Node[] = [];
    for (const p of text.split(/(`[^`]+`)/)) {
      if (!p) continue;
      if (p.length > 2 && p.startsWith('`') && p.endsWith('`')) out.push(this.h('code', {}, p.slice(1, -1)));
      else out.push(this.doc.createTextNode(p));
    }
    return out;
  }

  /** A body text: `inline`, or with its States where they were written. */
  prose(text: string, rich: VisualInline[] | undefined): Node[] {
    if (!rich) return this.inline(text);
    return rich.flatMap((part) => (typeof part === 'string' ? this.inline(part) : [drawState(part, this)]));
  }
}

/** Click and Enter / Space on something that isn't a button. */
function pressable(el: HTMLElement, onPress: () => void, expanded?: boolean): void {
  el.setAttribute('role', 'button');
  el.setAttribute('tabindex', '0');
  if (expanded !== undefined) el.setAttribute('aria-expanded', String(expanded));
  el.addEventListener('click', onPress);
  el.addEventListener('keydown', (e) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    onPress();
  });
}

/** Draws visual markup. Returns the figure; it holds its own state (folds, Source) from then on. */
export function renderVisual(markup: string, options: VisualOptions = {}): HTMLElement {
  const ctx = new Ctx(options.document ?? document, options.host ?? {});
  const { title, block = false, live = false } = options;
  const parsed = parseVisual(markup, { lenient: block, page: !!ctx.host.pageQuestion });
  const broken = parsed.errors.length > 0;
  if (block && broken && live) return ctx.h('figure', { class: 'visual' }, ctx.h('div', { class: 'visual-drawing' }, 'Drawing…'));

  // A block draws what it can; a broken tool call (or a block with nothing left to draw) shows its source.
  const partial = block && broken && parsed.nodes.length > 0;
  const sourceOnly = broken && !partial;
  // A block has no title line: its Source toggle sits in the space above it.
  const bare = block && !title && !broken;
  const head = ctx.h('figcaption', { class: 'visual-head' });
  const figure = ctx.h('figure', { class: `visual${bare ? ' bare' : ''}` }, head);
  if (title) head.append(ctx.h('span', { class: 'visual-title' }, title));
  if (partial) head.append(ctx.h('span', { class: 'visual-broken', title: parsed.errors.map((e) => `line ${e.line}: ${e.message}`).join('\n') }, "Couldn't draw part of this"));
  const sourceView = () => ctx.h('pre', { class: 'code-plain visual-source' }, markup);
  if (sourceOnly) {
    figure.append(ctx.h('div', { class: 'visual-broken' }, 'This visual could not be drawn; here is its source.'), sourceView());
    return figure;
  }
  // States alone are a few words, not a figure: no title line or Source toggle, so a page can set them in its own HTML.
  if (!broken && !title && parsed.nodes.length > 0 && parsed.nodes.every((n) => n.type === 'state')) {
    figure.remove();
    return ctx.h('span', { class: 'visual states' }, ...parsed.nodes.map((n) => drawNode(n, false, ctx)));
  }
  const body = ctx.h('div', { class: 'visual-body' });
  ctx.root = body;
  body.append(...parsed.nodes.map((n) => drawNode(n, false, ctx)));
  // An Ask drawn before the elements that show its options finds them now.
  for (const update of ctx.questions) update();
  let source = false;
  let shown: HTMLElement = body;
  const toggle = ctx.h('button', { class: `visual-toggle${partial ? ' shown' : ''}`, 'aria-pressed': 'false' }, 'Source');
  toggle.addEventListener('click', () => {
    source = !source;
    toggle.setAttribute('aria-pressed', String(source));
    toggle.textContent = source ? 'Visual' : 'Source';
    const next = source ? sourceView() : body;
    shown.replaceWith(next);
    shown = next;
  });
  head.append(toggle);
  figure.append(body);
  if (ctx.questions.length) questionUpdates.set(figure, ctx.questions);
  return figure;
}

const questionUpdates = new WeakMap<HTMLElement, (() => void)[]>();

/** Mount an ask_user question without going through markup or adding the reply figure frame. */
export function renderAsk(ask: VisualAsk, options: Pick<VisualOptions, 'document' | 'host'> & { context?: string } = {}): HTMLElement {
  const ctx = new Ctx(options.document ?? document, options.host ?? {});
  const control = drawAsk(ask, ctx, options.context);
  questionUpdates.set(control, ctx.questions);
  return control;
}

/** Sync after the host changes a draft or a set's status, keeping focus and the visual's folds. */
export function syncVisualQuestions(figure: HTMLElement): void {
  questionUpdates.get(figure)?.forEach((update) => update());
}

function drawNode(node: VisualNode, inCard: boolean, ctx: Ctx): HTMLElement {
  const el = drawElement(node, inCard, ctx);
  if ('step' in node && node.step) el.setAttribute('data-step', String(node.step));
  if ('choice' in node && node.choice) el.setAttribute('data-choice', node.choice);
  return el;
}

/** The step an arrow belongs to: the one of the element it leads into, so it shows with it. */
function stepped<T extends HTMLElement>(el: T, node: VisualNode): T {
  if ('step' in node && node.step) el.setAttribute('data-step', String(node.step));
  return el;
}

/** A part a <Linked> lights up: its name, and reachable by keyboard so focus lights it up too. */
function named(el: HTMLElement, name: string | undefined): void {
  if (!name) return;
  el.setAttribute('data-link', name);
  if (!el.hasAttribute('tabindex') && el.tagName !== 'BUTTON' && el.tagName !== 'A') el.setAttribute('tabindex', '0');
}

function drawElement(node: VisualNode, inCard: boolean, ctx: Ctx): HTMLElement {
  switch (node.type) {
    case 'ask':
      return drawAsk(node, ctx);
    case 'steps':
      return drawSteps(node, inCard, ctx);
    case 'linked':
      return drawLinked(node, inCard, ctx);
    case 'card':
      return drawCard(node, inCard, ctx);
    case 'column':
      return drawColumn(node, inCard, ctx);
    case 'row':
      return drawRow(node, inCard, ctx);
    case 'tree':
      return drawTree(node, inCard, ctx);
    case 'timeline':
      return drawTimeline(node, ctx);
    case 'bars':
      return drawBars(node, ctx);
    case 'image':
      return drawImage(node, ctx);
    case 'code':
      return drawCode(node, ctx);
    case 'state':
      return drawState(node, ctx);
    case 'assumes':
      return drawAssumes(node, ctx);
  }
}

/** A dot and a word, never colour alone. */
function drawState(node: Pick<VisualState, 'state' | 'word' | 'step'>, ctx: Ctx): HTMLElement {
  return ctx.h('span', { class: 'v-state', 'data-state': node.state, 'data-step': node.step }, node.word);
}

let assumesId = 0;

function drawAssumes(node: VisualAssumes, ctx: Ctx): HTMLElement {
  const id = `visual-assumes-${++assumesId}`;
  return ctx.h('div', { class: 'v-assumes' },
    ctx.h('div', { class: 'v-assumes-label', id }, 'Assumes'),
    ctx.h('ol', { 'aria-labelledby': id }, ...node.items.map((item) => ctx.h('li', {}, ...ctx.prose(item.text, item.rich)))));
}

let questionId = 0;

function foldedAnswer(ask: VisualAsk, ctx: Ctx) {
  const icon = ctx.h('span', { class: 'v-answer-state' });
  const summary = ctx.h('span', { class: 'v-answer-summary' });
  const action = ctx.h('span', { class: 'v-answer-action' });
  const children = [icon, ctx.h('span', { class: 'v-answer-question' }, ...ctx.inline(ask.title)), summary, action];
  const row = ask.settled
    ? ctx.h('div', { class: 'v-answer-result' }, ...children)
    : ctx.h('button', { class: 'v-answer-result', type: 'button' }, ...children);
  if (!ask.settled) row.addEventListener('click', () => ctx.host.onEvent?.({ type: 'edit-answer', key: ask.key }));
  return {
    row,
    update(mode: 'answered' | 'chat' | 'settled', text: string) {
      if (row.dataset.answerState !== mode) {
        row.dataset.answerState = mode;
        icon.replaceChildren(mode === 'settled'
          ? drawState({ state: 'done', word: 'Settled' }, ctx)
          : ctx.icon(mode === 'chat' ? 'message-square' : 'circle-check', 14));
        action.textContent = mode === 'chat' ? 'Answer here' : mode === 'answered' ? 'Change' : '';
      }
      if (mode === 'settled') summary.replaceChildren(...ctx.inline(text));
      else summary.textContent = mode === 'chat' ? 'Answered in the chat' : text;
    },
  };
}

/** A second click or Space clears a selected radio. The browser handles arrows and ordinary selection. */
function allowRadioClear(input: HTMLInputElement, label: HTMLLabelElement, answer: () => void): void {
  if (input.type !== 'radio') return;
  let wasChecked = false;
  const clear = () => {
    input.checked = false;
    answer();
  };
  label.addEventListener('pointerdown', () => { wasChecked = input.checked; });
  label.addEventListener('pointercancel', () => { wasChecked = false; });
  input.addEventListener('keydown', (event) => {
    if (event.key !== ' ') return;
    wasChecked = false;
    // Chromium does not dispatch a click when Space activates an already-checked radio.
    if (input.checked || event.repeat) event.preventDefault();
    if (input.checked && !event.repeat) clear();
  });
  input.addEventListener('click', () => {
    if (wasChecked) clear();
    wasChecked = false;
  });
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * The elements that show this Ask's options, with the choice key each shows: in the figure while it is drawn, the
 * figure after (a reply's choices stay in their own block), and on a page the whole document.
 */
function choiceElements(ask: VisualAsk, el: HTMLElement, ctx: Ctx): [Element, string][] {
  const scope: ParentNode | null = ctx.host.pageQuestion && el.isConnected ? ctx.doc : el.closest('.visual-body') ?? ctx.root;
  if (!scope) return [];
  const found: [Element, string][] = [];
  for (const node of scope.querySelectorAll('[data-choice]')) {
    const value = node.getAttribute('data-choice') ?? '';
    const at = value.indexOf(':');
    if (at > 0 && value.slice(0, at) === ask.key) found.push([node, value.slice(at + 1)]);
  }
  return found;
}

function drawAsk(ask: VisualAsk, ctx: Ctx, context?: string): HTMLElement {
  const id = `visual-question-${++questionId}`;
  const page = !!ctx.host.pageQuestion;
  const title = ctx.h('div', { class: 'v-ask-title', id, ...(page ? { role: 'heading', 'aria-level': '3' } : {}) }, ...ctx.inline(ask.title));
  ctx.host.pageQuestion?.(ask, title);
  const result = foldedAnswer(ask, ctx);
  const el = ctx.h('section', { class: 'v-ask', id: `${id}-control`, 'aria-label': ask.title, 'data-question-key': ask.key }, title);
  if (ask.settled) {
    const keys = ask.settled.split(',').map((key) => key.trim()).filter(Boolean);
    const picks = keys.map((key) => ask.children.find((choice) => choice.key === key)?.title);
    result.update('settled', picks.length && picks.every(Boolean) ? picks.join(' · ') : ask.settled);
    title.classList.add('v-ask-heading-hidden');
    el.append(result.row);
    // Elements that show its options keep the settled pick marked.
    const settle = () => {
      for (const [node, key] of choiceElements(ask, el, ctx)) {
        node.classList.add('v-option-settled');
        node.classList.toggle('selected', keys.includes(key));
      }
    };
    ctx.questions.push(settle);
    settle();
    return el;
  }

  const textOnly = ask.children.length === 0;
  const choices = ctx.h('div', { class: 'v-choices', ...(textOnly ? {} : { role: ask.multiple ? 'group' : 'radiogroup', 'aria-labelledby': id }) });
  const other = textOnly
    ? ctx.h('textarea', { class: 'v-answer-text', rows: 2, placeholder: 'Your answer', 'aria-labelledby': id })
    : ctx.h('input', { type: 'text', class: 'v-answer-text', placeholder: 'Something else…', 'aria-label': `Other answer for ${ask.title}` });
  const inputType = ask.multiple ? 'checkbox' : 'radio';
  const otherPick = textOnly ? null : ctx.h('input', { type: inputType, name: id });
  const options = ask.children.map((choice, i) => {
    const input = ctx.h('input', { type: inputType, name: id, value: choice.key });
    const head = ctx.h('label', { class: 'v-choice-head' }, input,
      ctx.h('span', { class: 'v-choice-letter', 'aria-hidden': 'true' }, LETTERS[i] ?? String(i + 1)),
      ctx.h('span', { class: 'v-choice-title' }, ...ctx.inline(choice.title)),
      (choice.suggested || choice.key === ask.recommend) ? ctx.h('span', { class: 'v-choice-recommend' }, 'Recommended') : null);
    const detail = choice.text || choice.children.length ? ctx.h('div', { class: 'v-choice-detail v-choice-content' },
      choice.text ? ctx.h('p', { class: 'v-text' }, ...ctx.prose(choice.text, choice.rich)) : null,
      ...choice.children.map((child) => drawNode(child, true, ctx))) : null;
    const remark = ctx.h('input', { type: 'text', class: 'v-answer-text', placeholder: 'Your remark', 'aria-label': `Remark on ${choice.title}` });
    const addRemark = ctx.h('button', { type: 'button', class: 'v-answer-edit' }, 'Add a remark');
    const comment = ctx.h('div', { class: 'v-choice-detail' }, addRemark, remark);
    addRemark.addEventListener('click', () => { addRemark.hidden = true; remark.hidden = false; remark.focus(); });
    remark.addEventListener('blur', () => {
      const show = !!remark.value.trim();
      remark.hidden = !show;
      addRemark.hidden = show;
    });
    const row = ctx.h('div', { class: 'v-choice' }, head, detail, comment);
    choices.append(row);
    return { choice, input, head, row, remark, addRemark, comment, letter: LETTERS[i] ?? String(i + 1), shown: [] as Element[] };
  });
  type Option = (typeof options)[number];
  const otherDetail = ctx.h('div', { class: 'v-choice-detail' });
  const otherHead = otherPick && ctx.h('label', { class: 'v-choice-head' }, otherPick, ctx.h('span', { 'aria-hidden': 'true' }), ctx.h('span', { class: 'v-choice-title' }, 'Other'));
  const otherRow = otherHead && ctx.h('div', { class: 'v-choice' }, otherHead, otherDetail);
  if (otherRow) {
    otherDetail.append(other);
    choices.append(otherRow);
  } else choices.append(other);
  const description = context ? ctx.h('p', { class: 'v-ask-context' }, ...ctx.inline(context)) : null;
  const hint = ctx.h('p', { class: 'v-ask-hint', hidden: true });
  el.append(...(description ? [description] : []), hint, choices, result.row);

  // Elements elsewhere that show an option (choice="…", data-choice="ask:key") are that option: they get its letter
  // and select it, and the Ask draws no row for it until it is picked (then a line for the remark).
  const wired = new WeakSet<Element>();
  const pick = (option: Option) => {
    if (option.input.disabled || choices.hidden) return;
    if (ask.multiple) option.input.checked = !option.input.checked;
    else if (option.input.checked) option.input.checked = false;
    else {
      for (const o of options) o.input.checked = o === option;
      if (otherPick) otherPick.checked = false;
    }
    answer();
  };
  const wire = (node: Element, option: Option) => {
    wired.add(node);
    node.classList.add('v-option');
    node.setAttribute('role', ask.multiple ? 'checkbox' : 'radio');
    node.setAttribute('aria-label', `${option.letter}: ${option.choice.title}`);
    if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '0');
    if (node.namespaceURI === 'http://www.w3.org/1999/xhtml') {
      const html = node as HTMLElement;
      const view = ctx.doc.defaultView;
      const position = html.isConnected && view?.getComputedStyle ? view.getComputedStyle(html).position : 'static';
      if (position === 'static') html.style.position = 'relative';
      const recommended = option.choice.suggested || option.choice.key === ask.recommend;
      html.append(ctx.h('span', { class: 'v-option-mark', 'aria-hidden': 'true' }, option.letter, recommended ? ctx.h('i', {}, 'Recommended') : null));
    }
    node.addEventListener('click', (event) => {
      const target = event.target as Element;
      if (target.closest('a, button, input, select, textarea, summary') && node.contains(target.closest('a, button, input, select, textarea, summary'))) return;
      if (ctx.doc.getSelection?.()?.type === 'Range') return;
      pick(option);
    });
    node.addEventListener('keydown', (event) => {
      const key = (event as KeyboardEvent).key;
      if (event.target !== node || (key !== 'Enter' && key !== ' ')) return;
      event.preventDefault();
      pick(option);
    });
  };
  const scanLinks = () => {
    for (const o of options) o.shown = [];
    for (const [node, key] of choiceElements(ask, el, ctx)) {
      const option = options.find((o) => o.choice.key === key);
      if (!option) continue;
      option.shown.push(node);
      if (!wired.has(node)) wire(node, option);
    }
    for (const o of options) o.row.classList.toggle('linked', o.shown.length > 0);
    const all = options.length > 0 && options.every((o) => o.shown.length > 0);
    hint.hidden = !all;
    if (all) hint.textContent = `Pick ${ask.multiple ? 'any' : 'one'} of the options marked ${options[0].letter}${options.length > 1 ? `–${options.at(-1)!.letter}` : ''}.`;
  };

  const syncSelections = () => {
    for (const { input, row, remark, addRemark, comment, shown } of options) {
      row.classList.toggle('selected', input.checked);
      comment.hidden = !input.checked;
      const show = !!remark.value.trim() || ctx.doc.activeElement === remark;
      remark.hidden = !show;
      addRemark.hidden = show;
      for (const node of shown) {
        node.classList.toggle('selected', input.checked);
        node.setAttribute('aria-checked', String(input.checked));
        if (input.disabled || choices.hidden) node.setAttribute('aria-disabled', 'true');
        else node.removeAttribute('aria-disabled');
      }
    }
    if (otherPick && otherRow) {
      otherRow.classList.toggle('selected', otherPick.checked);
      otherDetail.hidden = !otherPick.checked;
    }
  };
  const update = () => {
    const anchor = ctx.host.questionAnchor?.(ask.key);
    if (anchor) el.id = anchor;
    const state = ctx.host.question?.(ask.key);
    const mode = state?.mode;
    const folded = mode === 'answered' || mode === 'chat';
    scanLinks();
    hint.hidden ||= folded;
    const focusChoice = state?.mode === 'open' && ctx.doc.activeElement === result.row;
    title.classList.toggle('v-ask-heading-hidden', folded);
    choices.hidden = folded || mode === 'dropped';
    if (description) description.hidden = folded;
    result.row.hidden = !folded;
    for (const { choice, input, remark } of options) {
      input.checked = state?.choices.includes(choice.key) ?? false;
      input.disabled = !state;
      const value = state?.remarks && Object.hasOwn(state.remarks, choice.key) ? state.remarks[choice.key] : '';
      if (remark.value !== value) remark.value = value;
    }
    if (otherPick) {
      otherPick.checked = !!state?.other;
      otherPick.disabled = !state;
    }
    other.disabled = !state;
    const text = state?.text ?? '';
    if (other.value !== text) other.value = text;
    syncSelections();
    if (folded) {
      const selected = options.filter(({ choice }) => state?.choices.includes(choice.key)).map(({ choice, remark }) => {
        const note = remark.value.trim();
        return note ? `${choice.title} — ${note}` : choice.title;
      });
      if ((textOnly || state?.other) && text.trim()) selected.push(textOnly ? text.trim() : `Other: ${text.trim()}`);
      result.update(mode, selected.join(' · '));
    }
    if (focusChoice) (options.find(({ input }) => input.checked)?.input ?? (otherPick?.checked ? other : options[0]?.input ?? other)).focus();
  };
  const answer = () => {
    syncSelections();
    const selected = options.filter(({ input }) => input.checked);
    const remarks = Object.fromEntries(options.flatMap(({ choice, remark }) => remark.value ? [[choice.key, remark.value]] : []));
    ctx.host.onEvent?.({ type: 'answer', key: ask.key, choices: selected.map(({ choice }) => choice.key), text: other.value,
      other: textOnly || !!otherPick?.checked, remarks });
  };
  choices.addEventListener('change', (event) => {
    const type = (event.target as HTMLInputElement).type;
    if (type === 'radio' || type === 'checkbox') answer();
  });
  el.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement;
    if (event.ctrlKey || event.metaKey || event.altKey || target.closest('.v-ask') !== el || target.matches('textarea, input[type="text"]')) return;
    const option = options[Number(event.key) - 1];
    if (!option || option.input.disabled || choices.hidden) return;
    event.preventDefault();
    if (!ask.multiple && option.input.checked) {
      option.input.checked = false;
      answer();
    } else option.input.click();
  });
  for (const { input, head, remark } of options) {
    allowRadioClear(input, head, answer);
    remark.addEventListener('input', answer);
  }
  if (otherPick && otherHead) allowRadioClear(otherPick, otherHead, answer);
  other.addEventListener('input', () => {
    if (otherPick && other.value.trim()) {
      otherPick.checked = true;
      if (!ask.multiple) for (const { input } of options) input.checked = false;
    }
    answer();
  });
  ctx.questions.push(update);
  update();
  return el;
}

function drawColumn(column: VisualContainer, inCard: boolean, ctx: Ctx): HTMLElement {
  const el = ctx.h('div', { class: `v-column${column.arrows ? ' arrows' : ''}${inCard ? ' in-card' : ''}` });
  column.children.forEach((c, i) => {
    // A plain Row after a sibling in an arrowed Column is a branch: the arrow fans out to each child.
    const branch = column.arrows && i > 0 && c.type === 'row' && !c.arrows;
    if (column.arrows && i > 0) el.append(stepped(branch ? ctx.h('div', { class: 'v-stem', 'aria-hidden': 'true' }) : drawArrow('down', 'arrow' in c ? c.arrow : undefined, ctx), c));
    el.append(branch ? drawBranch(c as VisualContainer, inCard, ctx) : drawNode(c, inCard, ctx));
  });
  return el;
}

function drawBranch(row: VisualContainer, inCard: boolean, ctx: Ctx): HTMLElement {
  return ctx.h('div', { class: 'v-branch' }, ...row.children.map((c) => ctx.h('div', { class: 'v-branch-cell' }, stepped(drawArrow('down', 'arrow' in c ? c.arrow : undefined, ctx), c), drawNode(c, inCard, ctx))));
}

function drawRow(row: VisualContainer, inCard: boolean, ctx: Ctx): HTMLElement {
  if (!row.arrows) return ctx.h('div', { class: `v-row${inCard ? ' in-card' : ''}` }, ...row.children.map((c) => drawNode(c, inCard, ctx)));
  const el = ctx.h('div', { class: `v-flow-row${inCard ? ' in-card' : ''}` });
  row.children.forEach((c, i) => {
    if (i > 0) el.append(stepped(drawArrow('right', 'arrow' in c ? c.arrow : undefined, ctx), c));
    el.append(ctx.h('div', { class: 'v-flow-cell' }, drawNode(c, inCard, ctx)));
  });
  return el;
}

/** A connector with an optional label. Right-pointing arrows turn down when the visual is narrow. */
function drawArrow(dir: 'down' | 'right', label: string | undefined, ctx: Ctx): HTMLElement {
  return ctx.h(
    'div',
    { class: `v-arrow ${dir}${label ? ' labelled' : ''}` },
    label ? ctx.h('span', { class: 'v-arrow-label', title: label }, label) : null,
    ctx.h('span', { class: 'v-arrow-shaft', 'aria-hidden': 'true' }, ctx.svg('<svg class="v-arrow-head" viewBox="0 0 10 6" width="10" height="6"><path d="M1 1l4 4 4-4"></path></svg>')),
  );
}

function toneIcon(icon: VisualIcon | undefined, tone: VisualTone | undefined): string | null {
  return icon ?? (tone ? (TONE_ICON[tone] ?? null) : null);
}

function chipTitle(item: VisualCard | VisualItem, ctx: Ctx): HTMLElement {
  const text = item.type === 'item' ? ctx.inline(item.title) : [item.title];
  if (!ctx.host.cardChips || item.link || !item.title) return ctx.h('span', { class: 'v-title' }, ...text);
  const title = ctx.h('button', { type: 'button', class: 'v-title v-chip-title', title: `Add to composer: about: ${item.title}` }, ...text);
  title.addEventListener('click', (e) => {
    e.stopPropagation();
    ctx.host.onEvent?.({ type: 'chip', title: item.title });
  });
  return title;
}

function chipFold(chevron: Element, label: string, ctx: Ctx): HTMLButtonElement {
  return ctx.h('button', { type: 'button', class: 'v-chip-fold', 'aria-label': label }, chevron);
}

/** A fold beside a chip uses its own button; the rest of the surface can act on the chip. */
function visualFold(control: HTMLElement, toggle: () => void, expanded: boolean): void {
  if (control.tagName !== 'BUTTON') return pressable(control, toggle, expanded);
  control.setAttribute('aria-expanded', String(expanded));
  control.addEventListener('click', toggle);
}

/** The rest of a card or row takes the same action as its title, except for nested controls and folds. */
function chipSurface(el: HTMLElement, item: VisualCard | VisualItem, ctx: Ctx): void {
  if (!ctx.host.cardChips || item.link || !item.title || item.choice) return;
  el.classList.add('v-chip-surface');
  el.addEventListener('click', (e) => {
    const target = e.target as Element;
    if (target.closest('a, button, input, label, [role="button"]')) return;
    if (target.closest('.v-card, .v-item, .v-tree-row, .v-tl-item, .v-ask') !== el) return;
    // Inside an option, a click picks the option.
    if (el.closest('.v-option')) return;
    if (ctx.doc.getSelection?.()?.type === 'Range') return;
    ctx.host.onEvent?.({ type: 'chip', title: item.title });
  });
}

function drawCard(card: VisualCard, inCard: boolean, ctx: Ctx): HTMLElement {
  let open = false;
  const iconName = toneIcon(card.icon, card.tone);
  const meta = card.meta ?? card.progress?.label;
  const head = ctx.h('div', { class: `v-head${card.more ? ' expandable' : ''}` });
  if (iconName) head.append(ctx.icon(iconName, 16, 'v-icon'));
  const title = drawLinkedTitle(card, ctx);
  head.append(title);
  if (card.repo) head.append(ctx.h('span', { class: 'v-repo repo-hue', 'data-hue': nameHue(card.repo) }, card.repo));
  let chevron: Element | null = null;
  let fold: HTMLElement = head;
  if (meta || card.badge || card.more) {
    // Wraps as one piece under a long title, and stays on the right.
    const end = ctx.h('span', { class: 'v-head-end' });
    if (meta) end.append(ctx.h('span', { class: 'v-meta' }, meta));
    if (card.badge) end.append(ctx.h('span', { class: 'v-badge' }, card.badge));
    if (card.more) {
      chevron = ctx.chevron(false, 'v-chevron');
      if (title.classList.contains('v-chip-title')) fold = chipFold(chevron, `Details for ${card.title}`, ctx);
      end.append(fold === head ? chevron : fold);
    }
    head.append(end);
  }
  // Inside a card, a one-line item stays a plain line; one with a body, children or a number is a sub-card on a tile.
  const tile = inCard && (card.text !== undefined || card.children.length > 0 || card.value !== undefined);
  const el = ctx.h('div', {
    class: `${inCard ? 'v-item' : 'v-card'}${tile ? ' v-tile' : ''}${card.tone ? ` tone-${card.tone}` : ''}${card.value !== undefined ? ' value' : ''}${iconName ? ' has-icon' : ''}`,
  });
  named(el, card.name);
  chipSurface(el, card, ctx);
  if (card.value !== undefined) {
    el.append(ctx.h('div', { class: 'v-value-line' }, ctx.h('div', { class: 'v-value' }, card.value), card.change ? ctx.h('span', { class: 'v-change' }, card.change) : null));
  }
  el.append(head);
  if (card.progress) {
    const fill = ctx.h('span');
    fill.style.setProperty('--p', `${card.progress.fraction * 100}%`);
    el.append(ctx.h('div', { class: 'v-progress', role: 'progressbar', 'aria-valuenow': Math.round(card.progress.fraction * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, fill));
  }
  if (card.text) el.append(ctx.h('p', { class: 'v-text' }, ...ctx.prose(card.text, card.rich)));
  if (card.children.length > 0) el.append(ctx.h('div', { class: 'v-children' }, ...card.children.map((c) => drawNode(c, true, ctx))));
  if (card.more) {
    const more = card.more;
    let details: HTMLElement | null = null;
    visualFold(
      fold,
      () => {
        open = !open;
        fold.setAttribute('aria-expanded', String(open));
        chevron?.classList.toggle('open', open);
        if (open) el.append((details = drawMore(more, ctx)));
        else details?.remove();
      },
      false,
    );
  }
  return el;
}

/** Collapsed details, once opened: text and code. */
function drawMore(more: VisualMore, ctx: Ctx): HTMLElement {
  return ctx.h('div', { class: 'v-more' }, ...more.parts.map((p) => (p.type === 'text' ? ctx.h('p', {}, ...ctx.prose(p.text, p.rich)) : drawCode(p, ctx))));
}

/** A card's title, as a link when it has one the host can follow. */
function drawLinkedTitle(card: VisualCard, ctx: Ctx): HTMLElement {
  const info = ctx.link(card.link);
  if (!info || !card.link) return chipTitle(card, ctx);
  const label = ctx.h('span', { class: 'v-title' }, card.title);
  const link = card.link;
  if (info.href) {
    const a = ctx.h('a', { class: 'v-link', href: info.href, target: '_blank', rel: 'noreferrer', title: info.title }, label, ctx.icon('arrow-up-right', 12));
    a.addEventListener('click', (e) => {
      e.stopPropagation();
      if (ctx.host.onEvent?.({ type: 'link', link })) e.preventDefault();
    });
    return a;
  }
  const button = ctx.h('button', { class: 'v-link', title: info.title }, label, ctx.icon('arrow-up-right', 12));
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    ctx.follow(link, info);
  });
  return button;
}

/** The quiet link on the right of a tree or timeline line: a location like logout.ts:40, or an icon. */
function drawLinkChip(link: string, info: VisualLinkInfo, label: string | undefined, ctx: Ctx): HTMLElement {
  const button = ctx.h('button', { class: 'v-loc', title: info.title, 'aria-label': label ? undefined : info.title.split('\n')[0] }, label ?? ctx.icon('arrow-up-right', 12));
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    ctx.follow(link, info);
  });
  return button;
}

// ---------- trees and timelines ----------

const countItems = (it: VisualItem): number => it.children.reduce((n, c) => n + 1 + countItems(c), 0);

function drawTree(tree: VisualTree, inCard: boolean, ctx: Ctx): HTMLElement {
  return ctx.h('div', { class: `v-tree${inCard ? '' : ' boxed'}`, role: 'tree' }, ...tree.children.map((it) => drawTreeItem(it, 0, ctx)));
}

/**
 * A line of a tree. Items with children fold; a leaf with <More> opens its details; a leaf with a link opens it
 * when clicked. The location of a link shows on the right unless the title already names the file.
 */
function drawTreeItem(item: VisualItem, depth: number, ctx: Ctx): HTMLElement {
  const kids = item.children.length > 0;
  let open = !item.collapsed;
  let moreOpen = false;
  const info = ctx.link(item.link);
  const folds = kids || item.more !== undefined;
  const opensLink = !folds && info !== null;
  const showLabel = info !== null && info.label !== item.title;
  const iconName = toneIcon(item.icon, item.tone);
  const node = ctx.h('div', { class: `v-tree-node${item.tone ? ` tone-${item.tone}` : ''}`, role: 'treeitem', 'aria-expanded': kids ? String(open) : undefined });
  const row = ctx.h('div', { class: `v-tree-row${folds || opensLink ? ' pressable' : ''}`, title: opensLink ? info!.title : undefined });
  row.style.setProperty('--d', String(depth));
  const chevron = folds ? ctx.chevron(open && kids, 'v-tree-chevron') : null;
  const hasChip = ctx.host.cardChips && !item.link && !!item.title;
  const fold = hasChip && chevron ? chipFold(chevron, `${kids ? 'Children of' : 'Details for'} ${item.title}`, ctx) : row;
  row.append(fold === row ? (chevron ?? ctx.h('span', { class: 'v-tree-space' })) : fold);
  row.append(iconName ? ctx.icon(iconName, 15, 'v-icon') : ctx.h('span', { class: 'v-tree-noicon' }));
  if (hasChip) {
    const title = chipTitle(item, ctx);
    title.classList.add('v-tree-title');
    row.append(title);
    chipSurface(row, item, ctx);
  } else row.append(ctx.h('span', { class: 'v-tree-title' }, ...ctx.inline(item.title)));
  const note = ctx.h('span', { class: 'v-tree-note', title: item.text });
  const drawNote = () => {
    const hidden = kids && !open ? countItems(item) : 0;
    note.replaceChildren(...(item.text ? ctx.prose(item.text, item.rich) : []));
    if (hidden > 0) note.append(ctx.h('span', { class: 'v-tree-hidden' }, `${item.text ? ' · ' : ''}${hidden} item${hidden === 1 ? '' : 's'}`));
  };
  drawNote();
  row.append(note);
  if (item.meta) row.append(ctx.h('span', { class: 'v-meta' }, item.meta));
  if (info && item.link && (showLabel || folds)) row.append(drawLinkChip(item.link, info, showLabel ? info.label : undefined, ctx));
  if (item.step) node.setAttribute('data-step', String(item.step));
  named(row, item.name);
  node.append(row);

  let details: HTMLElement | null = null;
  let group: HTMLElement | null = null;
  const drawGroup = () => {
    group = ctx.h('div', { role: 'group' }, ...item.children.map((c) => drawTreeItem(c, depth + 1, ctx)));
    node.append(group);
  };
  if (kids && open) drawGroup();
  if (folds) {
    visualFold(
      fold,
      () => {
        if (kids) {
          open = !open;
          node.setAttribute('aria-expanded', String(open));
          fold.setAttribute('aria-expanded', String(open));
          chevron?.classList.toggle('open', open);
          drawNote();
          if (open) drawGroup();
          else group?.remove();
        } else {
          moreOpen = !moreOpen;
          fold.setAttribute('aria-expanded', String(moreOpen));
          chevron?.classList.toggle('open', moreOpen);
          if (moreOpen) {
            details = ctx.h('div', { class: 'v-tree-more' }, drawMore(item.more!, ctx));
            details.style.setProperty('--d', String(depth));
            row.after(details);
          } else details?.remove();
        }
      },
      kids ? open : moreOpen,
    );
  } else if (opensLink) {
    pressable(row, () => ctx.follow(item.link!, info!));
  }
  return node;
}

function drawTimeline(timeline: VisualTimeline, ctx: Ctx): HTMLElement {
  // Items after the running one are still to come.
  const now = timeline.children.findIndex((it) => it.tone === 'running');
  const when = Math.max(0, ...timeline.children.map((it) => it.when?.length ?? 0));
  const el = ctx.h('div', { class: `v-timeline${when ? '' : ' no-when'}` }, ...timeline.children.map((it, i) => drawTimelineItem(it, now >= 0 && i > now, ctx)));
  el.style.setProperty('--when', `${Math.min(when, 12) + 1}ch`);
  return el;
}

function drawTimelineItem(item: VisualItem, later: boolean, ctx: Ctx): HTMLElement {
  let open = false;
  const info = ctx.link(item.link);
  const title = chipTitle(item, ctx);
  const head = ctx.h('div', { class: `v-tl-head${item.more ? ' expandable' : ''}` }, title);
  if (item.meta) head.append(ctx.h('span', { class: 'v-meta' }, item.meta));
  if (info && item.link) head.append(drawLinkChip(item.link, info, info.label, ctx));
  const chevron = item.more ? ctx.chevron(false, 'v-chevron') : null;
  const fold = chevron && title.classList.contains('v-chip-title') ? chipFold(chevron, `Details for ${item.title}`, ctx) : head;
  if (chevron) head.append(fold === head ? chevron : fold);
  const body = ctx.h('div', { class: 'v-tl-body' }, head, item.text ? ctx.h('p', { class: 'v-text' }, ...ctx.prose(item.text, item.rich)) : null);
  if (item.more) {
    const more = item.more;
    let details: HTMLElement | null = null;
    visualFold(
      fold,
      () => {
        open = !open;
        fold.setAttribute('aria-expanded', String(open));
        chevron?.classList.toggle('open', open);
        if (open) body.append((details = drawMore(more, ctx)));
        else details?.remove();
      },
      false,
    );
  }
  const el = ctx.h(
    'div',
    { class: `v-tl-item${item.tone ? ` tone-${item.tone}` : ''}${later ? ' later' : ''}`, 'data-step': item.step },
    ctx.h('span', { class: 'v-tl-when' }, item.when ?? ''),
    ctx.h('span', { class: 'v-tl-rail', 'aria-hidden': 'true' }, ctx.h('span', { class: 'v-tl-dot' })),
    body,
  );
  named(el, item.name);
  chipSurface(el, item, ctx);
  return el;
}

// ---------- steps and linked parts ----------

/**
 * Steps through its parts: those with `step` are ghosted until their step (and marked current at it), one caption
 * shows at a time under them, with dots, "n of m", Back and Next (← and → while focus is inside) and Show all (the
 * whole picture with every caption as a numbered list). The captions share one cell, so the block keeps its height.
 */
function drawSteps(steps: VisualSteps, inCard: boolean, ctx: Ctx): HTMLElement {
  const total = Math.max(1, steps.captions.length);
  const parts = ctx.h('div', { class: 'v-steps-parts' }, ...steps.children.map((c) => drawNode(c, inCard, ctx)));
  const captions = steps.captions.map((c) => ctx.h('div', { class: 'v-step' }, ...ctx.inline(c)));
  const dots = ctx.h('span', { class: 'v-dots', 'aria-hidden': 'true' }, ...Array.from({ length: total }, () => ctx.h('i')));
  const count = ctx.h('span', { class: 'v-step-count' });
  const all = ctx.h('button', { class: 'v-steps-all', 'aria-pressed': 'false' }, 'Show all');
  const back = ctx.h('button', { class: 'v-step-button' }, 'Back');
  const next = ctx.h('button', { class: 'v-step-button' }, 'Next');
  const foot = ctx.h(
    'div',
    { class: 'v-steps-foot' },
    ctx.h('div', { class: 'v-step-text', 'aria-live': 'polite' }, ...captions),
    ctx.h('div', { class: 'v-steps-bar' }, dots, count, all, back, next),
  );
  const el = ctx.h('div', { class: 'v-steps', role: 'group', 'aria-roledescription': 'steps' }, parts, foot);
  let at = 1;
  let whole = false;
  const show = (n: number) => {
    at = Math.min(Math.max(1, n), total);
    el.toggleAttribute('data-all', whole);
    // Asked each time: a tree opened since then may have drawn more of them.
    for (const t of parts.querySelectorAll('[data-step]')) {
      const s = Number(t.getAttribute('data-step')) || 0;
      t.toggleAttribute('data-ghost', !whole && s > at);
      t.toggleAttribute('data-current', !whole && s === at);
    }
    captions.forEach((c, i) => c.toggleAttribute('data-on', whole || i === at - 1));
    [...dots.children].forEach((d, i) => d.toggleAttribute('data-on', i < at));
    count.textContent = `${at} of ${total}`;
    back.disabled = at === 1;
    next.textContent = at === total ? 'Start over' : 'Next';
    all.textContent = whole ? 'Step through' : 'Show all';
    all.setAttribute('aria-pressed', String(whole));
  };
  back.addEventListener('click', () => show(at - 1));
  next.addEventListener('click', () => show(at === total ? 1 : at + 1));
  all.addEventListener('click', () => {
    whole = !whole;
    show(whole ? at : 1);
  });
  el.addEventListener('keydown', (e) => {
    if (whole || e.defaultPrevented || (e.target as Element).closest?.('input, textarea, select')) return;
    if (e.key === 'ArrowRight') show(at + 1);
    else if (e.key === 'ArrowLeft') show(at - 1);
    else return;
    e.preventDefault();
  });
  show(1);
  return el;
}

/**
 * Parts that light up together: pointing at or focusing a part with a name lights up every part of this block with
 * the same name. Code lines are found by the pointer's position, so their text stays selectable.
 */
function drawLinked(linked: VisualLinked, inCard: boolean, ctx: Ctx): HTMLElement {
  const el = ctx.h('div', { class: 'v-linked' }, ...linked.children.map((c) => drawNode(c, inCard, ctx)));
  let hot: string | null = null;
  const light = (name: string | null) => {
    if (name === hot) return;
    hot = name;
    for (const n of el.querySelectorAll('[data-link]')) n.toggleAttribute('data-hot', name !== null && n.getAttribute('data-link') === name);
  };
  const nameOf = (n: Element | null | undefined) => (n && el.contains(n) ? n.getAttribute('data-link') : null);
  const nameAt = (e: MouseEvent): string | null => {
    const target = e.target as Element | null;
    const body = target?.closest?.('.v-code-body');
    if (body && el.contains(body) && body.querySelector('.v-code-line.named')) {
      const style = getComputedStyle(body);
      const i = Math.floor((e.clientY - body.getBoundingClientRect().top - (parseFloat(style.paddingTop) || 0)) / (parseFloat(style.lineHeight) || 19.2));
      return nameOf(body.querySelector(`.v-code-line.named[data-i="${i}"]`));
    }
    return nameOf(target?.closest?.('[data-link]'));
  };
  el.addEventListener('mousemove', (e) => light(nameAt(e)));
  el.addEventListener('mouseleave', () => light(null));
  el.addEventListener('focusin', (e) => light(nameOf((e.target as Element | null)?.closest?.('[data-link]'))));
  el.addEventListener('focusout', (e) => {
    if (!el.contains(e.relatedTarget as Node | null)) light(null);
  });
  return el;
}

// ---------- bars, images, code ----------

function drawBars(bars: VisualBars, ctx: Ctx): HTMLElement {
  const max = Math.max(0, ...bars.bars.map((b) => b.value)) || 1;
  const unit = !bars.title && bars.unit ? ` ${bars.unit}` : '';
  const el = ctx.h('div', { class: 'v-bars' });
  if (bars.title) el.append(ctx.h('div', { class: 'v-bars-title' }, bars.title, bars.unit ? ctx.h('span', {}, ` ${bars.unit}`) : null));
  for (const b of bars.bars) {
    const bar = ctx.h('div', { class: `v-bar${b.tone ? ` tone-${b.tone}` : ''}` }, ctx.h('span', { class: 'v-bar-fill' }), ctx.h('span', { class: 'v-bar-value' }, `${b.shown}${unit}`));
    bar.style.setProperty('--f', String(b.value / max));
    el.append(ctx.h('span', { class: 'v-bar-label', title: b.label }, b.label), bar);
  }
  return el;
}

function drawImage(image: VisualImage, ctx: Ctx): HTMLElement {
  const p = image.src.slice(5).trim();
  const info = ctx.link(`file:${p}`);
  const fig = ctx.h('figure', { class: 'v-image' });
  const missing = () => ctx.h('div', { class: 'v-image-missing' }, `${p} can't be shown.`);
  const frame = ctx.h('button', { class: 'v-image-frame', title: info?.title });
  if (info) frame.addEventListener('click', () => ctx.follow(`file:${p}`, info));
  fig.append(frame);
  if (image.caption) fig.append(ctx.h('figcaption', {}, image.caption));
  const show = (url: string | null) => {
    if (!url) return frame.replaceWith(missing());
    const img = ctx.h('img', { src: url, alt: image.caption ?? baseName(p), loading: 'lazy' });
    img.addEventListener('error', () => frame.replaceWith(missing()));
    frame.append(img);
  };
  const url = ctx.host.imageUrl ? ctx.host.imageUrl(p) : null;
  if (url && typeof url === 'object' && 'then' in url) url.then(show, () => show(null));
  else show(url);
  return fig;
}

function drawCode(code: VisualCode, ctx: Ctx): HTMLElement {
  const diff = code.lang === 'diff';
  const lines = code.code.split('\n');
  const first = code.start ?? 1;
  const numbers = code.start !== undefined && !diff;
  const marks = new Set(code.mark);
  const el = ctx.h('div', { class: 'v-code' });
  if (code.file) {
    // The header opens the file at the first marked line, else at the excerpt's first line.
    const line = code.mark[0] ?? code.start;
    const link = `file:${code.file}${line ? `:${line}` : ''}`;
    const info = ctx.link(link);
    // A plain line where the host can't open files (a standalone page).
    const head = ctx.h(
      info ? 'button' : 'div',
      { class: 'v-code-head', title: info?.title },
      ctx.icon('file-code', 14),
      ctx.h('span', {}, baseName(code.file), code.start !== undefined ? ctx.h('span', { class: 'v-code-at' }, `:${code.start}`) : null),
    );
    if (info) head.addEventListener('click', () => ctx.follow(link, info));
    el.append(head);
  }
  const body = ctx.h('div', { class: 'v-code-body' });
  lines.forEach((l, i) => {
    const cls = diff ? (l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : '') : marks.has(first + i) ? 'mark' : '';
    if (!cls) return;
    const line = ctx.h('div', { class: `v-code-line ${cls}`, 'aria-hidden': 'true' });
    line.style.top = `calc(6px + ${i} * 1.6em)`;
    body.append(line);
  });
  // Lines a <Linked> names: a layer per line that lights up with its parts. The pointer finds them by position
  // (the text stays selectable); the keyboard reaches them as stops of their own.
  for (const { line: n, name } of code.links) {
    const i = n - first;
    const line = ctx.h('div', { class: 'v-code-line named', 'data-i': i, 'aria-label': `Line ${n}` });
    line.style.top = `calc(6px + ${i} * 1.6em)`;
    named(line, name);
    body.append(line);
  }
  if (numbers) body.append(ctx.h('pre', { class: 'v-code-gutter', 'aria-hidden': 'true' }, lines.map((_, i) => first + i).join('\n')));
  const text = ctx.h('pre', { class: 'v-code-text' });
  const show = (html: string | null) => {
    if (html == null) return;
    text.className = 'v-code-text hljs';
    text.innerHTML = html;
  };
  const baked = ctx.host.codeHtml?.(code) ?? null;
  if (baked != null) show(baked);
  else {
    const html = codeHtml(code, ctx.host.highlight);
    if (html != null) show(html);
    else text.textContent = code.code;
    // With the file, highlight the excerpt in context (a comment that starts above it keeps its colour).
    if (ctx.host.loadFile && ctx.host.highlight && code.file && code.start !== undefined && !diff) {
      ctx.host.loadFile(code.file).then(
        (file) => {
          const lit = codeHtml(code, ctx.host.highlight, file);
          if (lit != null && lit !== html) show(lit);
        },
        () => {},
      );
    }
  }
  body.append(text);
  el.append(ctx.h('div', { class: 'v-code-scroll' }, body));
  return el;
}
