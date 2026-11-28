/**
 * Visual markup: the small JSX-like language agents write in ```visual blocks in their replies (docs/visuals-research.md,
 * docs/visual-blocks-plan.md). Boxes (Row, Column, Card), lines (Tree and Timeline with Item), details (More), Code, Bars and Image,
 * State (a dot and a word, on its own or in running text), Assumes (numbered assumptions with Assume),
 * and two wrappers: Steps (step through the parts, with Step captions) and Linked (parts that light up together):
 * string attributes and flags, text inside elements. It is parsed into a tree and drawn by the UI's own
 * components; nothing is ever run or inserted as HTML. Used by the Stop hook (strict, to return errors to the agent) and
 * by the UI (lenient, to draw it), so this module has no Node or DOM dependencies.
 */

/** Lucide icon names (kebab case) an agent may use. The UI maps each to its component. */
export const VISUAL_ICONS = [
  'check', 'x', 'circle-check', 'circle-x', 'circle-alert', 'triangle-alert', 'info', 'circle-help', 'ban',
  'circle-dot', 'circle-slash', 'clock', 'hourglass', 'history', 'loader', 'star', 'flag', 'lightbulb', 'target',
  'zap', 'sparkles', 'code', 'terminal', 'square-function', 'bug', 'git-branch', 'git-merge', 'git-pull-request',
  'git-commit-horizontal', 'git-compare', 'package', 'box', 'boxes', 'puzzle', 'wrench', 'settings', 'flask-conical',
  'file', 'file-text', 'file-code', 'file-json', 'file-diff', 'folder', 'folder-open', 'image', 'database', 'server',
  'cloud', 'globe', 'network', 'plug', 'cpu', 'layers', 'layout-template', 'workflow', 'route', 'list-tree',
  'list-checks', 'list', 'table', 'chart-column', 'chart-line', 'gauge', 'user', 'users', 'bot', 'brain',
  'message-square', 'mail', 'bell', 'eye', 'search', 'key-round', 'lock', 'lock-open', 'shield', 'shield-check',
  'arrow-right', 'repeat', 'refresh-cw', 'split', 'merge', 'play', 'pause', 'rocket', 'timer', 'hard-drive',
  'monitor', 'smartphone', 'calendar', 'link', 'download', 'upload', 'trash-2', 'pencil', 'plus', 'minus', 'tag',
  'scale', 'trending-up', 'trending-down', 'coins',
] as const;
export type VisualIcon = (typeof VISUAL_ICONS)[number];

export const VISUAL_TONES = ['accent', 'ok', 'warn', 'bad', 'running'] as const;
export type VisualTone = (typeof VISUAL_TONES)[number];

/** Where something stands, and the word a <State> without one says. */
export const VISUAL_STATES = { running: 'Running', done: 'Done', waiting: 'Needs you', failed: 'Failed' } as const;
export type VisualStateName = keyof typeof VISUAL_STATES;

/** Inside a <Steps>: the step from which this element shows (ghosted before it). */
type Stepped = {
  step?: number;
  /** This element shows an option of a question, "askKey:choiceKey"; the Ask then draws no row for that choice. */
  choice?: string;
};

/** A dot and a word. Without `state` (lenient drawing of a wrong one) the dot is neutral. */
export type VisualState = Stepped & { type: 'state'; state?: VisualStateName; word: string; line: number };

/** Running text with the States written in it, in order. */
export type VisualInline = string | VisualState;

/** A body text: `text` is all of it as plain text, State words included; `rich` is there only when it holds a State. */
type Prose = { text?: string; rich?: VisualInline[] };

export type VisualAssume = { text: string; rich?: VisualInline[]; line: number };
/** What a conclusion rests on, numbered. */
export type VisualAssumes = Stepped & { type: 'assumes'; items: VisualAssume[]; line: number };

export type VisualContainer = Stepped & {
  type: 'row' | 'column';
  arrows: boolean;
  /** Label of the arrow leading into this element. */
  arrow?: string;
  children: VisualNode[];
  line: number;
};

/** Steps through the parts inside: elements with `step` are ghosted until their step; one caption at a time. */
export type VisualSteps = {
  type: 'steps';
  /** The <Step> captions in order (plain text, `code` spans allowed): step n is captions[n - 1]. */
  captions: string[];
  children: VisualNode[];
  line: number;
};

/** Parts that light up together: cards and items with the same `link` name, and Code lines named in `links`. */
export type VisualLinked = { type: 'linked'; children: VisualNode[]; line: number };

export type VisualChoice = { type: 'choice'; key: string; title: string; text?: string; rich?: VisualInline[]; suggested?: boolean; children: VisualNode[]; line: number };
export type VisualAsk = {
  type: 'ask'; key: string; title: string; recommend?: string; settled?: string; multiple: boolean; children: VisualChoice[]; line: number;
};

/** Collapsed details: text and code, never boxes. */
export type VisualMore = { parts: ({ type: 'text'; text: string; rich?: VisualInline[] } | VisualCode)[] };

export type VisualCard = Stepped & {
  type: 'card';
  title: string;
  icon?: VisualIcon;
  /** Body text: plain text, `code` spans allowed. */
  text?: string;
  rich?: VisualInline[];
  /** A key number; the title is its label. */
  value?: string;
  /** Next to the key number: "+3%", "−81%". */
  change?: string;
  /** Quiet text on the right of the title: a time, a size, a line number. */
  meta?: string;
  /** A thin meter: fraction 0–1 and the label as written ("3/5", "60%"). */
  progress?: { fraction: number; label: string };
  tone?: VisualTone;
  badge?: string;
  repo?: string;
  /** `expert:<name>`, `file:<path>[:<line>]` or an http(s) URL. */
  link?: string;
  /** Inside a <Linked>: the name it shares with the parts it lights up with. */
  name?: string;
  arrow?: string;
  more?: VisualMore;
  children: VisualNode[];
  line: number;
};

/** A line in a Tree (nests) or a Timeline (has `when`). */
export type VisualItem = Stepped & {
  type: 'item';
  title: string;
  icon?: VisualIcon;
  tone?: VisualTone;
  /** A short note: beside the title in a tree, under it in a timeline. */
  text?: string;
  rich?: VisualInline[];
  meta?: string;
  link?: string;
  /** Inside a <Linked>: the name it shares with the parts it lights up with. */
  name?: string;
  when?: string;
  /** Tree only: starts folded. */
  collapsed: boolean;
  more?: VisualMore;
  children: VisualItem[];
  line: number;
};

export type VisualTree = Stepped & { type: 'tree'; arrow?: string; children: VisualItem[]; line: number };
export type VisualTimeline = Stepped & { type: 'timeline'; arrow?: string; children: VisualItem[]; line: number };

export type VisualBar = { label: string; value: number; shown: string; tone?: VisualTone; line: number };
export type VisualBars = Stepped & { type: 'bars'; title?: string; unit?: string; arrow?: string; bars: VisualBar[]; line: number };

export type VisualImage = Stepped & { type: 'image'; src: string; caption?: string; arrow?: string; line: number };

export type VisualCode = Stepped & {
  type: 'code';
  /** Dedented, as written: never entity-decoded. */
  code: string;
  lang?: string;
  /** A path in the agent's folders (no `file:`). */
  file?: string;
  /** The file's line number of the first line. */
  start?: number;
  /** Lines to highlight, in the same numbering as the gutter. */
  mark: number[];
  /** Inside a <Linked>: names of lines, in the same numbering as the gutter. */
  links: { line: number; name: string }[];
  arrow?: string;
  line: number;
};

export type VisualNode = VisualContainer | VisualCard | VisualTree | VisualTimeline | VisualBars | VisualImage | VisualCode | VisualState | VisualAssumes | VisualSteps | VisualLinked | VisualAsk;

export type VisualIssue = { line: number; message: string };

export type VisualParse = {
  nodes: VisualNode[];
  /** Any error means the visual is not shown. */
  errors: VisualIssue[];
  /** Shown anyway; the agent hears about them. */
  warnings: VisualIssue[];
};

export const VISUAL_LIMITS = {
  depth: 4,
  treeDepth: 6,
  elements: 60,
  rowChildren: 4,
  bars: 12,
  codeLines: 30,
  title: 80,
  text: 300,
  more: 600,
  badge: 24,
  value: 16,
  arrow: 30,
  state: 40,
  assumes: 7,
  assume: 140,
};

/**
 * The elements, their attributes and what each one means. The parser accepts exactly these attributes, and the
 * components reference agents read (`describeVisualElements`, in `visual_guide`) is written from the same text,
 * so the two can't drift.
 */
export const VISUAL_ELEMENTS = {
  row: {
    tag: 'Row',
    summary: `Puts its children side by side (at most ${VISUAL_LIMITS.rowChildren}; they stack on narrow screens).`,
    attrs: {
      arrows: 'Flag: an arrow from each child to the next.',
      arrow: 'Label of the arrow coming into this element.',
    },
  },
  column: {
    tag: 'Column',
    summary: 'Stacks its children. A Row directly inside an arrowed Column is a branch: the arrow fans out to each of its children.',
    attrs: {
      arrows: 'Flag: an arrow from each child to the next.',
      arrow: 'Label of the arrow coming into this element.',
    },
  },
  card: {
    tag: 'Card',
    summary: `A box. Text inside the tag is its body (plain text, \`code\` allowed, under ${VISUAL_LIMITS.text} characters). Cards inside a card become its rows, without a box of their own: use that for lists, findings, pros and cons.`,
    attrs: {
      title: `Required, under ${VISUAL_LIMITS.title} characters.`,
      icon: 'An icon from the list below.',
      tone: 'Meaning, from the tones below.',
      badge: `A short tag beside the title (under ${VISUAL_LIMITS.badge} characters), such as "Recommended".`,
      value: 'A key number ("42", "1.2 s"); the title becomes its label.',
      change: 'Next to value: "+3%", "-81%".',
      meta: 'Quiet text on the right: a time, a size, file.ts:42.',
      progress: 'A thin meter: "60" (percent) or "3/5".',
      repo: "A repo name, drawn in that repo's hue.",
      link: 'What a click opens (see links below); inside <Linked>, a name instead, shared with the parts it belongs with.',
      arrow: 'Label of the arrow coming into this element.',
    },
  },
  tree: {
    tag: 'Tree',
    summary: 'Nested Items: folder layouts, call trees, component trees, the shape of a config. The user can fold items that have children.',
    attrs: { arrow: 'Label of the arrow coming into this element.' },
  },
  timeline: {
    tag: 'Timeline',
    summary: `Items with when: what happened or what comes next (an incident, a run, the PRs of a plan). Items after the one with tone="running" show as still to come. Items don't nest here.`,
    attrs: { arrow: 'Label of the arrow coming into this element.' },
  },
  item: {
    tag: 'Item',
    summary: 'A line in a Tree (nests) or a Timeline. Text inside it is a short note.',
    attrs: {
      title: `Required, under ${VISUAL_LIMITS.title} characters.`,
      icon: 'An icon from the list below.',
      tone: 'Meaning, from the tones below.',
      note: 'The note, instead of text inside the tag.',
      meta: 'Quiet text on the right.',
      link: 'What a click opens (see links below); inside <Linked>, a name instead, shared with the parts it belongs with.',
      when: 'Timeline only: "10:42", "PR 1", "Day 2".',
      collapsed: 'Flag, Tree only: starts folded.',
    },
  },
  more: {
    tag: 'More',
    summary: `Inside a Card or an Item, once: details the user opens with a click (reasoning, evidence), so lists stay short. Text (a State may sit in it) and Code only, under ${VISUAL_LIMITS.more} characters of text.`,
    attrs: {},
  },
  code: {
    tag: 'Code',
    summary: `An excerpt of at most ${VISUAL_LIMITS.codeLines} lines, written as is (no escaping) up to </Code>. Copy the lines from the file: they are checked against it.`,
    attrs: {
      file: "The file it comes from, relative to your folder; the user can open it there. Leave it off for code that isn't in the repo.",
      line: "The file's line number of the first line.",
      mark: 'Lines to highlight ("42", "42-44", "40, 43"), in the same numbers as line.',
      lang: 'The language, when there is no file; "diff" colours +/- lines.',
      links: 'Inside <Linked>: names for lines, "42=check, 44-45=expiry", in the same numbers as line.',
      arrow: 'Label of the arrow coming into this element.',
    },
  },
  bars: {
    tag: 'Bars',
    summary: `A few numbers compared, as Bar elements (at most ${VISUAL_LIMITS.bars}).`,
    attrs: {
      title: 'A few words above the bars.',
      unit: 'The unit of every value ("ms", "MB").',
      arrow: 'Label of the arrow coming into this element.',
    },
  },
  bar: {
    tag: 'Bar',
    summary: 'One bar in Bars: <Bar label="…" value="420" />.',
    attrs: {
      label: 'Required: what the bar is.',
      value: 'Required: a number of 0 or more, without the unit.',
      tone: 'Meaning, from the tones below.',
    },
  },
  image: {
    tag: 'Image',
    summary: 'An image from your folder, such as a screenshot you took: <Image src="file:shots/a.png" />.',
    attrs: {
      src: 'Required: file:<path> to a png, jpg, gif, webp or svg in your folder.',
      caption: 'A line under the image.',
      arrow: 'Label of the arrow coming into this element.',
    },
  },
  state: {
    tag: 'State',
    summary:
      `Where something stands: a dot and a word (the text inside, under ${VISUAL_LIMITS.state} characters; without any: ${Object.values(VISUAL_STATES).join(', ')}). It goes on its own, like a Card, or inside the text of a Card, Item, Choice, More or Assume. On a page, a <c-visual> that holds only States sits inline in your HTML, such as a table cell. For real state only; tone says what something means.`,
    attrs: {
      state: 'Required: running, done, waiting (needs the user) or failed.',
    },
  },
  assumes: {
    tag: 'Assumes',
    summary: `What a conclusion rests on and you didn't check: <Assume> lines (at most ${VISUAL_LIMITS.assumes}), numbered under "Assumes". Put it under the conclusion.`,
    attrs: {},
  },
  assume: {
    tag: 'Assume',
    summary: `One assumption directly inside Assumes, one line: <Assume>One API process in production.</Assume> (plain text, \`code\` allowed, under ${VISUAL_LIMITS.assume} characters).`,
    attrs: {},
  },
  steps: {
    tag: 'Steps',
    summary:
      'Steps through what it holds: its <Step> captions, one per step, and the parts. Any element inside with step="n" is ghosted until step n, so the whole picture reads before the first step; the reader moves with Back and Next or the arrow keys, or shows everything at once. Not inside another Steps.',
    attrs: {},
  },
  step: {
    tag: 'Step',
    summary: `A caption in <Steps>, in order: what happens at that step (plain text, \`code\` allowed, under ${VISUAL_LIMITS.text} characters).`,
    attrs: {},
  },
  linked: {
    tag: 'Linked',
    summary:
      'Parts that light up together when the reader points at one: Cards and Items with the same link="name", and Code lines named with links="42=name". Each name needs at least two parts. Not inside another Linked.',
    attrs: {},
  },
  ask: {
    tag: 'Ask',
    summary: 'Puts a question beside the visual or paragraph it belongs to. Holds one or more Choices.',
    attrs: {
      key: 'Required: a short name unique across the reply or page, returned with the answer.',
      title: `Required: the question, under ${VISUAL_LIMITS.title} characters.`,
      recommend: 'The key of a Choice to label Recommended. All choices start unselected.',
      multiple: 'Flag: the user can pick more than one Choice.',
      settled: 'Pages only: show a settled answer in place. Give one or more comma-separated Choice keys, or the answer in words.',
    },
  },
  choice: {
    tag: 'Choice',
    summary: 'An option directly inside Ask. Holds optional short text and small visuals, such as a Card or a Code excerpt.',
    attrs: {
      key: 'Required: a short name unique within this Ask, returned with the answer.',
      title: `Required: the option label, under ${VISUAL_LIMITS.title} characters.`,
    },
  },
} satisfies Record<string, { tag: string; summary: string; attrs: Record<string, string> }>;

type ElementType = keyof typeof VISUAL_ELEMENTS;
const ELEMENTS = Object.fromEntries(Object.entries(VISUAL_ELEMENTS).map(([k, v]) => [k, v.tag])) as Record<ElementType, string>;
const ELEMENT_LIST = Object.values(ELEMENTS).join(', ');

const ATTRS = Object.fromEntries(Object.entries(VISUAL_ELEMENTS).map(([k, v]) => [k, Object.keys(v.attrs)])) as Record<ElementType, string[]>;
/** Elements that are blocks: they go at the top, in a Row or Column, or in a Card. */
const BLOCKS = new Set<ElementType>(['row', 'column', 'card', 'tree', 'timeline', 'bars', 'image', 'code', 'state', 'assumes', 'steps', 'linked', 'ask']);
/** Elements that take step="n" inside a <Steps>. */
const STEPPED = new Set<ElementType>(['row', 'column', 'card', 'tree', 'timeline', 'item', 'bars', 'image', 'code', 'state', 'assumes']);
/** A link name in a <Linked>: a short word, unlike the links a click follows. */
const LINK_NAME = /^[A-Za-z][\w-]{0,30}$/;
const ASK_KEY = /^[A-Za-z0-9][\w.-]{0,39}$/;
/** choice="key", or "ask:key" to name the question. */
const CHOICE_REF = /^(?:[A-Za-z0-9][\w.-]{0,39}:)?[A-Za-z0-9][\w.-]{0,39}$/;
/** Elements that can show an option with choice="…": the element becomes that option. */
const CHOOSABLE = new Set<ElementType>(['row', 'column', 'card', 'tree', 'timeline', 'bars', 'image', 'code']);
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|avif)$/i;
const MAX_ISSUES = 12;

type Attr = { value: string | true; line: number };
type Text = { text: string; line: number };
type RawCode = { raw: string; line: number };
/** `unknown`: an element that isn't one (its tag name), drawn as a plain card. */
type Raw = { type: ElementType; unknown?: string; attrs: Map<string, Attr>; children: (Raw | Text | RawCode)[]; line: number };
const tagOf = (raw: Raw) => raw.unknown ?? ELEMENTS[raw.type];

class Scanner {
  pos = 0;
  line = 1;
  constructor(readonly src: string) {}
  get done(): boolean {
    return this.pos >= this.src.length;
  }
  peek(n = 0): string {
    return this.src[this.pos + n] ?? '';
  }
  startsWith(s: string): boolean {
    return this.src.startsWith(s, this.pos);
  }
  next(): string {
    const c = this.src[this.pos++] ?? '';
    if (c === '\n') this.line++;
    return c;
  }
  skipSpace(): void {
    while (!this.done && /\s/.test(this.peek())) this.next();
  }
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ' };

function decode(s: string): string {
  return s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Code as the agent indented it inside the markup: drop the blank first and last lines and the common indent. */
export function dedent(raw: string): string {
  const lines = raw.replace(/\t/g, '  ').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length));
  return lines.map((l) => l.slice(Number.isFinite(indent) ? indent : 0).trimEnd()).join('\n');
}

/** "42", "42-44" or "40, 42-43" into line numbers. Null when it doesn't parse. */
function parseMark(s: string): number[] | null {
  const out: number[] = [];
  for (const part of s.split(',')) {
    const m = /^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*$/.exec(part);
    if (!m) return null;
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (to < from || to - from > 200) return null;
    for (let n = from; n <= to; n++) out.push(n);
  }
  return out;
}

/** Splits `file:path:42` into the path and the line. */
export function splitFileLink(link: string): { path: string; line?: number } {
  const p = link.replace(/^file:/, '').trim();
  const m = /^(.*\S):(\d+)$/.exec(p);
  return m ? { path: m[1], line: Number(m[2]) } : { path: p };
}

/**
 * Parse visual markup. Never throws. Strict by default, for checking: every issue is an error. `lenient`, for
 * drawing: small flaws are repaired without a word (unknown attributes dropped, long values cut with an ellipsis,
 * a tag left open closed at the end of its parent, an unknown icon or tone left out), and `errors` holds only
 * what could not be drawn as written: dropped elements or text, an unknown element (drawn as a plain card).
 */
export function parseVisual(markup: string, options: { lenient?: boolean; allowAsk?: boolean; page?: boolean } = {}): VisualParse {
  const errors: VisualIssue[] = [];
  const warnings: VisualIssue[] = [];
  const err = (line: number, message: string) => {
    if (errors.length < MAX_ISSUES) errors.push({ line, message });
  };
  const warn = (line: number, message: string) => {
    if (warnings.length < MAX_ISSUES) warnings.push({ line, message });
  };
  const lenient = options.lenient === true;
  /** An issue lenient mode repairs: an error when checking, nothing when drawing. */
  const flaw = (line: number, message: string) => {
    if (!lenient) err(line, message);
  };

  // ---------- tags into a raw tree ----------
  const s = new Scanner(markup.replace(/\r\n?/g, '\n'));
  const top: Raw = { type: 'column', attrs: new Map(), children: [], line: 1 };
  const stack: Raw[] = [top];
  let text = '';
  let textLine = 1;
  const flushText = () => {
    if (text.trim()) stack[stack.length - 1].children.push({ text: decode(text), line: textLine });
    text = '';
  };

  while (!s.done) {
    if (s.startsWith('<!--')) {
      flushText();
      const end = s.src.indexOf('-->', s.pos + 4);
      const stop = end < 0 ? s.src.length : end + 3;
      while (s.pos < stop) s.next();
      continue;
    }
    if (s.peek() === '<' && /[A-Za-z/]/.test(s.peek(1))) {
      flushText();
      const line = s.line;
      s.next();
      const closing = s.peek() === '/';
      if (closing) s.next();
      let name = '';
      while (/[A-Za-z0-9_.-]/.test(s.peek())) name += s.next();
      const type = elementType(name);
      if (!type && !closing) err(line, `<${name}> is not an element; use ${ELEMENT_LIST}.`);
      if (type === 'ask' && !closing && options.allowAsk === false) err(line, '<Ask> is for chats. Use ask_user for questions in an expert reply.');

      if (closing) {
        s.skipSpace();
        if (s.peek() === '>') s.next();
        else flaw(line, `</${name}> is missing its ">".`);
        if (!type) {
          // An unknown element, drawn as a card, closes by its own name (its opening tag was reported).
          const at = stack.findLastIndex((r, i) => i > 0 && r.unknown === name);
          if (at > 0) stack.length = at;
          else err(line, `</${name}> is not an element; use ${ELEMENT_LIST}.`);
          continue;
        }
        const open = stack.length > 1 ? stack[stack.length - 1] : null;
        if (!open) flaw(line, `</${ELEMENTS[type]}> has no matching opening tag.`);
        else if (open.type !== type || open.unknown) {
          flaw(line, `</${ELEMENTS[type]}> closes <${tagOf(open)}> from line ${open.line}; close that one first.`);
          // Recover: pop up to a matching element if there is one.
          const at = stack.findLastIndex((r, i) => i > 0 && r.type === type);
          if (at > 0) stack.length = at;
        } else stack.pop();
        continue;
      }

      const attrs = new Map<string, Attr>();
      let selfClosing = false;
      for (;;) {
        s.skipSpace();
        if (s.done) {
          err(line, `<${name}> is never finished; it needs ">" or "/>".`);
          break;
        }
        if (s.peek() === '>') {
          s.next();
          break;
        }
        if (s.startsWith('/>')) {
          s.next();
          s.next();
          selfClosing = true;
          break;
        }
        const attrLine = s.line;
        let key = '';
        while (/[A-Za-z0-9_:-]/.test(s.peek())) key += s.next();
        if (!key) {
          flaw(attrLine, `Unexpected "${s.peek()}" in <${name}>. Attributes look like title="Text"; flags like arrows stand alone.`);
          // Skip to the end of the tag.
          while (!s.done && s.peek() !== '>') s.next();
          if (!s.done) s.next();
          break;
        }
        s.skipSpace();
        let value: string | true = true;
        if (s.peek() === '=') {
          s.next();
          s.skipSpace();
          const q = s.peek();
          if (q === '"' || q === "'") {
            s.next();
            let v = '';
            while (!s.done && s.peek() !== q) v += s.next();
            if (s.done) err(attrLine, `The value of ${key} is missing its closing ${q}.`);
            else s.next();
            value = decode(v);
          } else if (q === '{') {
            // Lenient with JSX habits: arrows={true}, title={"Text"}.
            s.next();
            let v = '';
            let depth = 1;
            while (!s.done) {
              const c = s.peek();
              if (c === '{') depth++;
              if (c === '}' && --depth === 0) break;
              v += s.next();
            }
            if (!s.done) s.next();
            const t = v.trim();
            if (t === 'true') value = true;
            else if (t === 'false') value = 'false';
            else if (/^-?\d+(\.\d+)?$/.test(t)) value = t;
            else if (/^(["'`])[\s\S]*\1$/.test(t)) value = t.slice(1, -1);
            else flaw(attrLine, `${key}={${t}} is code; write ${key}="text" instead.`);
          } else {
            let v = '';
            while (!s.done && !/[\s>]/.test(s.peek()) && !s.startsWith('/>')) v += s.next();
            value = v;
            warn(attrLine, `Put the value of ${key} in quotes: ${key}="${v}".`);
          }
        }
        if (attrs.has(key)) flaw(attrLine, `${key} appears twice on <${name}>.`);
        attrs.set(key, { value, line: attrLine });
      }
      const raw: Raw = type ? { type, attrs, children: [], line } : { type: 'card', unknown: name, attrs, children: [], line };
      stack[stack.length - 1].children.push(raw);
      if (type === 'code' && !selfClosing) {
        // Everything up to </Code> is the code itself, taken literally.
        const end = /<\/code\s*>/i.exec(s.src.slice(s.pos));
        const stop = end ? s.pos + end.index : s.src.length;
        const codeLine = s.line;
        let body = '';
        while (s.pos < stop) body += s.next();
        raw.children.push({ raw: body, line: codeLine });
        if (end) for (let i = 0; i < end[0].length; i++) s.next();
        else flaw(line, `<Code> from line ${line} is never closed; end the code with </Code>.`);
        continue;
      }
      if (!selfClosing) stack.push(raw);
      continue;
    }
    if (!text) textLine = s.line;
    text += s.next();
  }
  flushText();
  for (const open of stack.slice(1).reverse()) flaw(open.line, `<${tagOf(open)}> from line ${open.line} is never closed.`);

  // ---------- raw tree into nodes, with checks ----------
  let count = 0;
  const counted = (raw: Raw) => {
    count++;
    if (count === VISUAL_LIMITS.elements + 1) flaw(raw.line, `More than ${VISUAL_LIMITS.elements} elements; keep a visual small and split it, or use Mermaid.`);
  };

  /**
   * Where the conversion is: inside a <Steps> (its caption count, for step="n") and inside a <Linked> (where each
   * name is used, so a name only one part has is caught). Set around their children and restored after.
   */
  let scope: { steps?: { count: number; line: number }; linked?: { uses: Map<string, { line: number; parts: number }>; line: number }; inChoice?: boolean } = {};
  const useName = (name: string, line: number) => {
    const uses = scope.linked!.uses;
    const u = uses.get(name);
    if (u) u.parts++;
    else uses.set(name, { line, parts: 1 });
  };

  const checkAttrs = (raw: Raw) => {
    if (raw.unknown) return;
    const allowed = ATTRS[raw.type];
    for (const [key, a] of raw.attrs) {
      if (allowed.includes(key)) continue;
      if (key === 'step' && STEPPED.has(raw.type)) continue;
      if (key === 'choice' && CHOOSABLE.has(raw.type)) continue;
      if (key === 'when' && raw.type === 'card') flaw(a.line, 'when belongs on an <Item> in a <Timeline>, not on a Card.');
      else if (allowed.length === 0) flaw(a.line, `<${ELEMENTS[raw.type]}> takes no attributes.`);
      else flaw(a.line, `<${ELEMENTS[raw.type]}> has no attribute ${key}; it takes ${allowed.join(', ')}.`);
    }
  };
  const str = (raw: Raw, key: string, max?: number): string | undefined => {
    const a = raw.attrs.get(key);
    if (!a) return undefined;
    if (a.value === true) {
      flaw(a.line, `${key} needs a value: ${key}="…".`);
      return undefined;
    }
    const v = a.value.replace(/\s+/g, ' ').trim();
    if (!v) return undefined;
    if (max && v.length > max) {
      flaw(a.line, `${key} "${v.slice(0, 28)}…" is ${v.length} characters; keep it under ${max}.`);
      return `${v.slice(0, max - 1).trimEnd()}…`;
    }
    return v;
  };
  const flag = (raw: Raw, key: string): boolean => {
    const a = raw.attrs.get(key);
    if (!a) return false;
    if (a.value !== true && a.value !== 'true' && a.value !== 'false') flaw(a.line, `${key} is a flag: write it on its own, like <${ELEMENTS[raw.type]} ${key}>.`);
    return a.value !== 'false';
  };
  const iconOf = (raw: Raw): VisualIcon | undefined => {
    const name = str(raw, 'icon');
    if (!name) return undefined;
    if ((VISUAL_ICONS as readonly string[]).includes(name)) return name as VisualIcon;
    flaw(raw.attrs.get('icon')!.line, `icon "${name}" is not in the icon list.`);
    return undefined;
  };
  const toneOf = (raw: Raw): VisualTone | undefined => {
    const name = str(raw, 'tone');
    if (!name) return undefined;
    if ((VISUAL_TONES as readonly string[]).includes(name)) return name as VisualTone;
    flaw(raw.attrs.get('tone')!.line, `tone "${name}" is unknown; use ${VISUAL_TONES.join(', ')}.`);
    return undefined;
  };
  /** A Card's or Item's link: one a click follows, or inside a <Linked> the name of the parts it lights up with. */
  const linkOf = (raw: Raw): { link?: string; name?: string } => {
    const link = str(raw, 'link');
    if (!link) return {};
    if (/^(expert:.+|file:.+|https?:\/\/\S+)$/.test(link)) return { link };
    const line = raw.attrs.get('link')!.line;
    if (scope.linked && LINK_NAME.test(link)) {
      useName(link, line);
      return { name: link };
    }
    if (LINK_NAME.test(link)) {
      flaw(line, `link="${link}" is a name, and names only work inside <Linked>. A link a click follows is expert:<name>, file:<path> or an http(s) URL.`);
    } else {
      flaw(line, `link "${link}" must be expert:<name>, file:<path> (or file:<path>:<line>) or an http(s) URL${scope.linked ? ', or a name (a short word) for the parts it lights up with' : ''}.`);
    }
    return {};
  };
  /** step="n" inside a <Steps>: from which step the element shows. */
  const stepOf = (raw: Raw): number | undefined => {
    const a = raw.attrs.get('step');
    if (!a) return undefined;
    const v = a.value === true ? '' : a.value.trim();
    if (!/^\d+$/.test(v) || Number(v) < 1) {
      flaw(a.line, `step="${v}" must be a step number, like step="2".`);
      return undefined;
    }
    if (!scope.steps) {
      flaw(a.line, 'step only works inside <Steps>; put the parts you step through in one, with a <Step> caption per step.');
      return undefined;
    }
    const { count, line } = scope.steps;
    if (Number(v) > count) {
      flaw(a.line, `step="${v}", but the <Steps> from line ${line} has ${count} <Step> caption${count === 1 ? '' : 's'}; add a caption for each step or use a lower number.`);
      return Math.max(1, count);
    }
    return Number(v);
  };
  const arrowOf = (raw: Raw, incoming: boolean): string | undefined => {
    const arrow = str(raw, 'arrow', VISUAL_LIMITS.arrow);
    if (arrow && !incoming) {
      warn(
        raw.attrs.get('arrow')!.line,
        `arrow="${arrow}" was dropped: no arrow leads into this element. arrow labels the arrow coming in from the previous sibling, so the first child of an arrowed Column or Row has none, and the parent needs the arrows flag.`,
      );
    }
    return arrow;
  };
  const elementsOf = (raw: Raw) => raw.children.filter((c): c is Raw => 'type' in c);
  const textsOf = (raw: Raw) => raw.children.filter((c): c is Text => 'text' in c);
  const cut = (text: string, max: number) => `${text.slice(0, max - 1).trimEnd()}…`;
  const isState = (c: Raw | Text | RawCode): c is Raw & { type: 'state' } => 'type' in c && c.type === 'state' && !c.unknown;

  /** The States written in running text: those in an unbroken run of text and States that has some text. */
  const statesInText = (raw: Raw): Set<Raw> => {
    const out = new Set<Raw>();
    let run: Raw[] = [];
    let text = false;
    for (const c of [...raw.children, null]) {
      if (c && 'text' in c) text = true;
      else if (c && isState(c)) run.push(c);
      else {
        if (text) for (const state of run) out.add(state);
        run = [];
        text = false;
      }
    }
    return out;
  };

  const convertState = (raw: Raw): VisualState | null => {
    counted(raw);
    checkAttrs(raw);
    for (const c of elementsOf(raw)) flaw(c.line, '<State> holds its word only.');
    const name = str(raw, 'state');
    const state = name && Object.hasOwn(VISUAL_STATES, name) ? (name as VisualStateName) : undefined;
    if (!state) flaw(raw.line, `<State> needs state="…": ${Object.keys(VISUAL_STATES).join(', ')}.`);
    let word = textsOf(raw).map((t) => t.text).join(' ').replace(/\s+/g, ' ').trim();
    if (word.length > VISUAL_LIMITS.state) {
      flaw(raw.line, `The word of <State> is ${word.length} characters; keep it under ${VISUAL_LIMITS.state} and say the rest beside it.`);
      word = cut(word, VISUAL_LIMITS.state);
    }
    word ||= state ? VISUAL_STATES[state] : (name ?? '');
    return word ? { type: 'state', state, word, step: stepOf(raw), line: raw.line } : null;
  };

  /** Text and the States in it, in document order, as one body text. */
  const proseFrom = (parts: (Text | Raw)[], what: string, max: number): Prose => {
    const segments: VisualInline[] = [];
    let states = false;
    for (const part of parts) {
      const last = segments.at(-1);
      if ('text' in part) {
        if (typeof last === 'string') segments[segments.length - 1] = `${last} ${part.text}`;
        else segments.push(part.text);
        continue;
      }
      const state = convertState(part);
      if (!state) continue;
      states = true;
      // Only space can have sat between two States, and blank text isn't kept.
      if (last !== undefined && typeof last !== 'string') segments.push(' ');
      segments.push(state);
    }
    const rich = segments.map((seg) => (typeof seg === 'string' ? seg.replace(/\s+/g, ' ') : seg));
    if (typeof rich[0] === 'string') rich[0] = rich[0].trimStart();
    const end = rich.length - 1;
    if (typeof rich[end] === 'string') rich[end] = (rich[end] as string).trimEnd();
    const body = rich.map((seg) => (typeof seg === 'string' ? seg : seg.word)).join('');
    if (body.length > max) {
      flaw(parts[0].line, `The text of ${what} is ${body.length} characters; keep it under ${max}.`);
      return { text: cut(body, max) };
    }
    if (!body) return {};
    return states ? { text: body, rich: rich.filter((seg) => seg !== '') } : { text: body };
  };

  /** An element's body text, with the States in `inline` where they were written. */
  const proseOf = (raw: Raw, what: string, max: number, inline: ReadonlySet<Raw> = new Set()): Prose =>
    proseFrom(raw.children.filter((c): c is Text | Raw => 'text' in c || ('type' in c && inline.has(c))), what, max);
  const statesOf = (raw: Raw): Set<Raw> => new Set(elementsOf(raw).filter(isState));

  const misplaced = (raw: Raw, where: string) => {
    if (raw.type === 'item') err(raw.line, `<Item> goes in a Tree or a Timeline; ${where === 'Card' ? 'inside a Card, use a nested Card' : 'use a Card here'}.`);
    else if (raw.type === 'more') err(raw.line, '<More> goes inside a Card or an Item, once.');
    else if (raw.type === 'bar') err(raw.line, '<Bar> goes inside <Bars>.');
    else if (raw.type === 'step') err(raw.line, '<Step> is a caption: it goes directly inside <Steps>.');
    else if (raw.type === 'choice') err(raw.line, '<Choice> goes directly inside <Ask>.');
    else if (raw.type === 'assume') err(raw.line, '<Assume> goes directly inside <Assumes>.');
    else err(raw.line, `<${ELEMENTS[raw.type]}> can't go in a <${where}>.`);
  };

  const convertMore = (raw: Raw): VisualMore => {
    counted(raw);
    checkAttrs(raw);
    const parts: VisualMore['parts'] = [];
    let length = 0;
    let run: (Text | Raw)[] = [];
    const endRun = () => {
      // What's limited is the text of all the parts together, below.
      const { text: t, rich } = run.length ? proseFrom(run, '<More>', Infinity) : ({} as Prose);
      run = [];
      if (!t) return;
      parts.push({ type: 'text', text: t, ...(rich ? { rich } : {}) });
      length += t.length;
    };
    for (const c of raw.children) {
      if ('text' in c || isState(c)) run.push(c);
      else if ('type' in c) {
        endRun();
        if (c.type === 'code') parts.push(convertCode(c, false));
        else err(c.line, `<More> holds text, <State> and <Code> only; <${tagOf(c)}> can't go in it.`);
      }
    }
    endRun();
    if (length > VISUAL_LIMITS.more) flaw(raw.line, `The text in <More> is ${length} characters; keep it under ${VISUAL_LIMITS.more}.`);
    if (parts.length === 0) flaw(raw.line, '<More> is empty.');
    return { parts };
  };
  /** The one <More> of a Card or Item, if any. */
  const moreOf = (raw: Raw): VisualMore | undefined => {
    const mores = elementsOf(raw).filter((c) => c.type === 'more');
    if (mores.length > 1) flaw(mores[1].line, `<${ELEMENTS[raw.type]}> from line ${raw.line} has more than one <More>; use one.`);
    return mores.length ? convertMore(mores[0]) : undefined;
  };

  const convertCode = (raw: Raw, incoming: boolean): VisualCode => {
    counted(raw);
    checkAttrs(raw);
    const body = raw.children.find((c): c is RawCode => 'raw' in c);
    const code = body ? dedent(body.raw) : '';
    if (!code.trim()) flaw(raw.line, '<Code> is empty; put the code between <Code> and </Code>.');
    const lines = code.split('\n').length;
    if (lines > VISUAL_LIMITS.codeLines) flaw(raw.line, `<Code> has ${lines} lines; show at most ${VISUAL_LIMITS.codeLines} (the lines that matter).`);
    const fileAttr = str(raw, 'file');
    const file = fileAttr?.replace(/^file:/, '').trim() || undefined;
    let start: number | undefined;
    const lineAttr = str(raw, 'line');
    if (lineAttr !== undefined) {
      if (/^\d+$/.test(lineAttr) && Number(lineAttr) > 0) start = Number(lineAttr);
      else flaw(raw.attrs.get('line')!.line, `line="${lineAttr}" must be the file's line number of the first line, like line="40".`);
      if (!file) warn(raw.attrs.get('line')!.line, 'line numbers the code, but without file="…" the user can\'t open it.');
    }
    let mark: number[] = [];
    const markAttr = str(raw, 'mark');
    if (markAttr !== undefined) {
      const parsed = parseMark(markAttr);
      if (!parsed) flaw(raw.attrs.get('mark')!.line, `mark="${markAttr}" must be line numbers like "42", "42-44" or "40, 43".`);
      else {
        const first = start ?? 1;
        const outside = parsed.filter((n) => n < first || n >= first + lines);
        if (outside.length) {
          warn(raw.attrs.get('mark')!.line, `mark ${outside.join(', ')} is outside the code (lines ${first}–${first + lines - 1}); mark uses the file's line numbers when line is set, else 1 is the first line.`);
        }
        mark = parsed.filter((n) => !outside.includes(n));
      }
    }
    // links="42=check, 44-45=expiry": names for lines, for a surrounding <Linked>.
    const links: VisualCode['links'] = [];
    const linksAttr = str(raw, 'links');
    if (linksAttr !== undefined) {
      const at = raw.attrs.get('links')!.line;
      const first = start ?? 1;
      const names = new Set<string>();
      for (const part of linksAttr.split(/,(?=\s*\d)/)) {
        const m = /^\s*([\d\s,–-]+?)\s*=\s*(\S+)\s*$/.exec(part);
        const nums = m ? parseMark(m[1]) : null;
        if (!m || !nums || !LINK_NAME.test(m[2])) {
          flaw(at, `links="${linksAttr}" must name lines like "42=check, 44-45=expiry" (line numbers, then a short word).`);
          break;
        }
        const outside = nums.filter((n) => n < first || n >= first + lines);
        if (outside.length) warn(at, `links ${outside.join(', ')} is outside the code (lines ${first}–${first + lines - 1}); links uses the same numbers as line.`);
        for (const n of nums) if (!outside.includes(n)) links.push({ line: n, name: m[2] });
        names.add(m[2]);
      }
      if (!scope.linked) {
        flaw(at, 'links only works inside <Linked>, which lights up the lines with the parts of the same name.');
        links.length = 0;
      } else for (const name of names) useName(name, at);
    }
    for (const c of elementsOf(raw)) flaw(c.line, `<Code> can't hold other elements.`);
    return { type: 'code', code, lang: str(raw, 'lang'), file, start, mark, links, step: stepOf(raw), arrow: arrowOf(raw, incoming), line: raw.line };
  };

  const convertItem = (raw: Raw, depth: number, inTimeline: boolean): VisualItem => {
    counted(raw);
    checkAttrs(raw);
    if (depth === VISUAL_LIMITS.treeDepth + 1) flaw(raw.line, `The tree is more than ${VISUAL_LIMITS.treeDepth} levels deep; flatten it.`);
    const title = str(raw, 'title', VISUAL_LIMITS.title);
    if (!title) flaw(raw.line, '<Item> needs a title="…".');
    const when = str(raw, 'when', VISUAL_LIMITS.badge);
    if (when && !inTimeline) flaw(raw.attrs.get('when')!.line, 'when only works on an <Item> in a <Timeline>.');
    const collapsed = flag(raw, 'collapsed');
    if (raw.attrs.has('collapsed') && inTimeline) flaw(raw.attrs.get('collapsed')!.line, 'collapsed only works on an <Item> in a <Tree>.');
    const children: VisualItem[] = [];
    for (const c of elementsOf(raw)) {
      if (c.type === 'more' || isState(c)) continue;
      if (c.type !== 'item') {
        misplaced(c, 'Item');
        continue;
      }
      if (inTimeline) {
        err(c.line, "A Timeline's items don't nest; put them one after another.");
        continue;
      }
      children.push(convertItem(c, depth + 1, false));
    }
    if (collapsed && children.length === 0 && !inTimeline) warn(raw.attrs.get('collapsed')!.line, 'collapsed has no effect on an item without children.');
    const more = moreOf(raw);
    // The note: text and States inside the tag, or note="…" (a common guess).
    const note = proseOf(raw, `"${title ?? 'an item'}"`, VISUAL_LIMITS.text, statesOf(raw));
    if (more && children.length) flaw(raw.line, `<Item title="${title ?? ''}"> has children, so it folds; put the <More> on one of its children or in a note.`);
    return {
      type: 'item',
      title: title ?? '',
      icon: iconOf(raw),
      tone: toneOf(raw),
      text: note.text ?? str(raw, 'note', VISUAL_LIMITS.text),
      rich: note.rich,
      meta: str(raw, 'meta', VISUAL_LIMITS.badge),
      ...linkOf(raw),
      step: stepOf(raw),
      when,
      collapsed: collapsed && children.length > 0,
      more,
      children,
      line: raw.line,
    };
  };

  const progressOf = (raw: Raw): VisualCard['progress'] => {
    const v = str(raw, 'progress');
    if (v === undefined) return undefined;
    const frac = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(v);
    if (frac && Number(frac[2]) > 0) return { fraction: Math.min(1, Number(frac[1]) / Number(frac[2])), label: `${frac[1]}/${frac[2]}` };
    const pct = /^(\d+(?:\.\d+)?)\s*%?$/.exec(v);
    if (pct && Number(pct[1]) <= 100) return { fraction: Number(pct[1]) / 100, label: `${pct[1]}%` };
    flaw(raw.attrs.get('progress')!.line, `progress="${v}" must be a percentage like "60" or a count like "3/5".`);
    return undefined;
  };

  const questionKeys = new Set<string>();
  const keyOf = (raw: Raw, used: Set<string>): string | undefined => {
    const key = str(raw, 'key');
    if (!key || !ASK_KEY.test(key)) {
      err(raw.line, `<${tagOf(raw)}> needs a short key (letters, digits, hyphens, underscores or dots).`);
      return;
    }
    if (used.has(key)) {
      err(raw.line, `Duplicate <${tagOf(raw)}> key "${key}".`);
      return;
    }
    used.add(key);
    return key;
  };

  // `incoming`: an arrow leads into this element (it follows a sibling in an arrowed parent, or sits in a branch Row).
  /** choice="…" on an element, resolved against the block's Asks once they are all parsed. */
  const choiceRefs: { node: Stepped; value: string; line: number }[] = [];
  const convert = (raw: Raw, depth: number, incoming: boolean): VisualNode | null => {
    const node = convertNode(raw, depth, incoming);
    const a = CHOOSABLE.has(raw.type) ? raw.attrs.get('choice') : undefined;
    if (node && a) {
      const value = a.value === true ? '' : a.value.trim();
      if (scope.inChoice) flaw(a.line, 'choice is for an element outside the Ask; inside a <Choice> it already shows that option.');
      else if (!CHOICE_REF.test(value)) flaw(a.line, `choice="${value}" must be a Choice key, or "ask:key" to name the question.`);
      else choiceRefs.push({ node: node as Stepped, value, line: a.line });
    }
    return node;
  };
  const convertNode = (raw: Raw, depth: number, incoming: boolean): VisualNode | null => {
    if (raw.type === 'code') return convertCode(raw, incoming);
    if (isState(raw)) return convertState(raw);
    counted(raw);
    if (depth === VISUAL_LIMITS.depth + 1) flaw(raw.line, `Nested more than ${VISUAL_LIMITS.depth} levels deep; flatten it.`);
    checkAttrs(raw);
    const tag = tagOf(raw);
    const elements = elementsOf(raw);
    const texts = textsOf(raw);

    switch (raw.type) {
      case 'ask': {
        if (scope.inChoice) {
          err(raw.line, '<Ask> cannot go inside a <Choice>.');
          return null;
        }
        const key = keyOf(raw, questionKeys);
        const title = str(raw, 'title', VISUAL_LIMITS.title);
        if (!title) err(raw.line, '<Ask> needs a title="…".');
        for (const t of texts) err(t.line, 'Put the question in the <Ask> title and the option text in <Choice>.');
        const children: VisualChoice[] = [];
        const choiceKeys = new Set<string>();
        const outer = scope;
        scope = { ...scope, inChoice: true };
        for (const c of elements) {
          if (c.type !== 'choice') {
            misplaced(c, 'Ask');
            continue;
          }
          counted(c);
          checkAttrs(c);
          const choiceKey = keyOf(c, choiceKeys);
          const choiceTitle = str(c, 'title', VISUAL_LIMITS.title);
          if (!choiceTitle) err(c.line, '<Choice> needs a title="…".');
          const inline = statesInText(c);
          const content: VisualNode[] = [];
          for (const part of elementsOf(c)) {
            if (inline.has(part)) continue;
            if (!BLOCKS.has(part.type)) misplaced(part, 'Choice');
            else {
              const node = convert(part, depth + 2, false);
              if (node) content.push(node);
            }
          }
          const prose = proseOf(c, 'a <Choice>', VISUAL_LIMITS.text, inline);
          if (choiceKey && choiceTitle) children.push({ type: 'choice', key: choiceKey, title: choiceTitle, ...prose, children: content, line: c.line });
        }
        scope = outer;
        if (!children.length) err(raw.line, '<Ask> needs at least one <Choice>.');
        const recommend = str(raw, 'recommend');
        const hasRecommended = children.some((c) => c.key === recommend);
        if (raw.attrs.has('recommend') && !hasRecommended) flaw(raw.line, 'recommend must name a <Choice> key in this <Ask>.');
        const multiple = flag(raw, 'multiple');
        const settled = options.page ? str(raw, 'settled') : undefined;
        if (raw.attrs.has('settled') && !options.page) flaw(raw.line, 'settled on <Ask> is for pages.');
        if (raw.attrs.has('settled') && options.page && !settled) flaw(raw.line, 'settled on <Ask> needs Choice keys or the answer in words.');
        return key && title && children.length ? { type: 'ask', key, title, multiple, recommend: hasRecommended ? recommend : undefined, ...(settled ? { settled } : {}), children, line: raw.line } : null;
      }
      case 'card': {
        const given = raw.attrs.get('title')?.value;
        const title = raw.unknown ? (typeof given === 'string' && given.trim() ? given.trim().slice(0, VISUAL_LIMITS.title) : raw.unknown) : str(raw, 'title', VISUAL_LIMITS.title);
        if (!title) flaw(raw.line, '<Card> needs a title="…".');
        const value = str(raw, 'value', VISUAL_LIMITS.value);
        const change = str(raw, 'change', VISUAL_LIMITS.value);
        if (change && value === undefined) warn(raw.attrs.get('change')!.line, 'change sits next to a value; without value="…" it was dropped.');
        const inline = statesInText(raw);
        const children: VisualNode[] = [];
        for (const c of elements) {
          if (c.type === 'more' || inline.has(c)) continue;
          if (!BLOCKS.has(c.type)) misplaced(c, 'Card');
          else {
            const node = convert(c, depth + 1, false);
            if (node) children.push(node);
          }
        }
        const prose = proseOf(raw, `"${title ?? 'a card'}"`, VISUAL_LIMITS.text, inline);
        return {
          type: 'card',
          title: title ?? '',
          icon: iconOf(raw),
          text: prose.text,
          rich: prose.rich,
          value,
          change: value !== undefined ? change : undefined,
          meta: str(raw, 'meta', VISUAL_LIMITS.badge),
          progress: progressOf(raw),
          tone: toneOf(raw),
          badge: str(raw, 'badge', VISUAL_LIMITS.badge),
          repo: str(raw, 'repo'),
          ...linkOf(raw),
          step: stepOf(raw),
          arrow: arrowOf(raw, incoming),
          more: moreOf(raw),
          children,
          line: raw.line,
        };
      }
      case 'tree':
      case 'timeline': {
        for (const t of texts) err(t.line, `Text "${t.text.trim().slice(0, 30)}" sits directly in <${tag}>; put it in an <Item>.`);
        const timeline = raw.type === 'timeline';
        const children: VisualItem[] = [];
        for (const c of elements) {
          if (c.type === 'item') children.push(convertItem(c, 1, timeline));
          else if (c.type === 'card') err(c.line, `A <${tag}> holds <Item>s, not Cards: <Item title="…">.`);
          else misplaced(c, tag);
        }
        if (children.length === 0) flaw(raw.line, `<${tag}> is empty; give it <Item>s.`);
        return { type: raw.type, step: stepOf(raw), arrow: arrowOf(raw, incoming), children, line: raw.line };
      }
      case 'bars': {
        for (const t of texts) err(t.line, `Text "${t.text.trim().slice(0, 30)}" sits directly in <Bars>; use <Bar label="…" value="…" />.`);
        const bars: VisualBar[] = [];
        for (const c of elements) {
          if (c.type !== 'bar') {
            err(c.line, `<Bars> holds <Bar> elements only, not <${tagOf(c)}>.`);
            continue;
          }
          counted(c);
          checkAttrs(c);
          for (const e of elementsOf(c)) flaw(e.line, '<Bar> holds nothing; write <Bar label="…" value="…" />.');
          const label = str(c, 'label', VISUAL_LIMITS.title);
          if (!label) flaw(c.line, '<Bar> needs a label="…".');
          const shown = str(c, 'value', VISUAL_LIMITS.value);
          const value = shown !== undefined ? Number(shown.replace(/[,_\s]/g, '')) : NaN;
          if (shown === undefined) flaw(c.line, '<Bar> needs a value="…", a number.');
          else if (!Number.isFinite(value) || value < 0) flaw(c.attrs.get('value')!.line, `value="${shown}" must be a number of 0 or more; put the unit on <Bars unit="…">.`);
          bars.push({ label: label ?? '', value: Number.isFinite(value) ? Math.max(0, value) : 0, shown: shown ?? '', tone: toneOf(c), line: c.line });
        }
        if (bars.length === 0) flaw(raw.line, '<Bars> is empty; give it <Bar label="…" value="…" /> elements.');
        if (bars.length > VISUAL_LIMITS.bars) flaw(raw.line, `<Bars> has ${bars.length} bars; keep it to ${VISUAL_LIMITS.bars}, or use a Mermaid xychart.`);
        return { type: 'bars', title: str(raw, 'title', VISUAL_LIMITS.title), unit: str(raw, 'unit', VISUAL_LIMITS.badge), step: stepOf(raw), arrow: arrowOf(raw, incoming), bars, line: raw.line };
      }
      case 'image': {
        for (const c of [...elements, ...texts]) flaw(c.line, '<Image> holds nothing; write <Image src="file:…" caption="…" />.');
        const src = str(raw, 'src');
        if (!src) err(raw.line, '<Image> needs src="file:<path>".');
        else if (!src.startsWith('file:')) err(raw.attrs.get('src')!.line, `src="${src}" must be file:<path>, an image in your folder.`);
        else if (!IMAGE_EXT.test(src)) err(raw.attrs.get('src')!.line, `src="${src}" is not an image (png, jpg, gif, webp, svg).`);
        if (!src || !src.startsWith('file:') || !IMAGE_EXT.test(src)) return null;
        return { type: 'image', src, caption: str(raw, 'caption', VISUAL_LIMITS.text), step: stepOf(raw), arrow: arrowOf(raw, incoming), line: raw.line };
      }
      case 'steps': {
        for (const t of texts) err(t.line, `Text "${t.text.trim().slice(0, 30)}" sits directly in <Steps>; put captions in <Step> and the parts in Cards.`);
        const outer = scope;
        if (outer.steps) err(raw.line, `<Steps> can't go inside another <Steps> (line ${outer.steps.line}); use one and number the steps through.`);
        const captions: string[] = [];
        for (const c of elements.filter((e) => e.type === 'step')) {
          counted(c);
          checkAttrs(c);
          for (const e of elementsOf(c)) err(e.line, `<Step> holds its caption's text only; put <${tagOf(e)}> among the parts of the <Steps>.`);
          const caption = proseOf(c, 'a <Step>', VISUAL_LIMITS.text).text;
          if (!caption) flaw(c.line, '<Step> is empty; write what happens at that step.');
          captions.push(caption ?? '');
        }
        if (captions.length === 0) flaw(raw.line, '<Steps> has no <Step> captions; write one <Step> per step, in order.');
        const parts = elements.filter((e) => e.type !== 'step');
        if (parts.length === 0) flaw(raw.line, '<Steps> has nothing to step through; put the parts after the <Step> captions, with step="n" on what shows from step n.');
        scope = outer.steps ? outer : { ...outer, steps: { count: Math.max(1, captions.length), line: raw.line } };
        const children: VisualNode[] = [];
        for (const c of parts) {
          if (!BLOCKS.has(c.type)) misplaced(c, 'Steps');
          else {
            const node = convert(c, depth, false);
            if (node) children.push(node);
          }
        }
        scope = outer;
        // Nested by mistake: the inner one draws as its parts (the error above says why).
        if (outer.steps) return { type: 'column', arrows: false, children, line: raw.line };
        return { type: 'steps', captions, children, line: raw.line };
      }
      case 'assumes': {
        for (const t of texts) err(t.line, `Text "${t.text.trim().slice(0, 30)}" sits directly in <Assumes>; put each assumption in an <Assume>.`);
        const items: VisualAssume[] = [];
        for (const c of elements) {
          if (c.type !== 'assume') {
            err(c.line, `<Assumes> holds <Assume> lines only, not <${tagOf(c)}>.`);
            continue;
          }
          counted(c);
          checkAttrs(c);
          for (const e of elementsOf(c)) if (!isState(e)) err(e.line, `<Assume> holds its line's text (a State may sit in it), not <${tagOf(e)}>.`);
          const { text: body, rich } = proseOf(c, 'an <Assume>', VISUAL_LIMITS.assume, statesOf(c));
          if (body) items.push({ text: body, rich, line: c.line });
          else flaw(c.line, '<Assume> is empty; write the assumption in one line.');
        }
        if (elements.length === 0) flaw(raw.line, '<Assumes> is empty; give it <Assume> lines.');
        if (items.length > VISUAL_LIMITS.assumes) flaw(raw.line, `<Assumes> has ${items.length} lines; keep the ${VISUAL_LIMITS.assumes} that would change the conclusion if wrong.`);
        return items.length ? { type: 'assumes', items, step: stepOf(raw), line: raw.line } : null;
      }
      case 'linked': {
        for (const t of texts) err(t.line, `Text "${t.text.trim().slice(0, 30)}" sits directly in <Linked>; put it in a Card.`);
        const outer = scope;
        if (outer.linked) err(raw.line, `<Linked> can't go inside another <Linked> (line ${outer.linked.line}); one is enough, with a name for each group of parts.`);
        const linked = outer.linked ?? { uses: new Map<string, { line: number; parts: number }>(), line: raw.line };
        scope = { ...outer, linked };
        const children: VisualNode[] = [];
        for (const c of elements) {
          if (!BLOCKS.has(c.type)) misplaced(c, 'Linked');
          else {
            const node = convert(c, depth, false);
            if (node) children.push(node);
          }
        }
        scope = outer;
        if (outer.linked) return { type: 'column', arrows: false, children, line: raw.line };
        if (elements.length === 0) flaw(raw.line, '<Linked> is empty.');
        else if (linked.uses.size === 0) flaw(raw.line, '<Linked> has no named parts; give the parts that go together the same link="name" (on Code, links="42=name").');
        for (const [name, use] of linked.uses) {
          if (use.parts < 2) flaw(use.line, `link name "${name}" is used by one part only; give the part it goes with the same name (link="${name}" on a Card or Item, links="42=${name}" on a Code line), or leave it out.`);
        }
        return { type: 'linked', children, line: raw.line };
      }
      default: {
        // row / column
        const container = raw.type as 'row' | 'column';
        for (const t of texts) err(t.line, `Text "${t.text.trim().slice(0, 30)}" sits directly in <${tag}>; put it in a Card.`);
        const arrows = flag(raw, 'arrows');
        if (elements.length === 0) flaw(raw.line, `<${tag}> is empty.`);
        if (container === 'row' && elements.length > VISUAL_LIMITS.rowChildren) {
          warn(raw.line, `<Row> has ${elements.length} children; more than ${VISUAL_LIMITS.rowChildren} wrap onto a second line.`);
        }
        // A plain Row that follows a sibling in an arrowed Column is a branch: each child gets its own arrow.
        const branch = container === 'row' && !arrows && incoming;
        const children: VisualNode[] = [];
        elements.forEach((c, i) => {
          if (!BLOCKS.has(c.type)) return misplaced(c, tag);
          const node = convert(c, depth + 1, branch || (arrows && i > 0));
          if (node) children.push(node);
        });
        return { type: container, arrows, step: stepOf(raw), arrow: arrowOf(raw, incoming), children, line: raw.line };
      }
    }
  };

  for (const t of top.children) if ('text' in t) err(t.line, `Text "${t.text.trim().slice(0, 30)}" is outside any element; put it in a Card.`);
  const nodes: VisualNode[] = [];
  for (const c of top.children) {
    if (!('type' in c)) continue;
    if (!BLOCKS.has(c.type)) {
      misplaced(c, 'top level');
      continue;
    }
    const node = convert(c, 1, false);
    if (node) nodes.push(node);
  }
  if (nodes.length === 0 && errors.length === 0) err(1, 'The markup has no elements.');
  if (choiceRefs.length) {
    const asks: VisualAsk[] = [];
    walkVisual(nodes, (n) => { if (n.type === 'ask') asks.push(n); });
    for (const ref of choiceRefs) {
      const [askKey, choiceKey] = ref.value.includes(':') ? ref.value.split(':') : [undefined, ref.value];
      const ask = askKey ? asks.find((q) => q.key === askKey) : asks.length === 1 ? asks[0] : undefined;
      if (!ask) {
        // On a page the question may sit in another <c-visual>; the page check matches those.
        if (askKey && options.page) ref.node.choice = ref.value;
        else if (askKey) flaw(ref.line, `choice="${ref.value}": this visual has no <Ask key="${askKey}">.`);
        else flaw(ref.line, asks.length
          ? `choice="${choiceKey}": this visual has ${asks.length} Asks; name the question, like choice="${asks[0].key}:${choiceKey}".`
          : `choice="${choiceKey}" needs its <Ask> in the same visual${options.page ? ', or the question named: choice="ask:key"' : ''}.`);
        continue;
      }
      if (!ask.children.some((c) => c.key === choiceKey)) {
        flaw(ref.line, `choice="${ref.value}": <Ask key="${ask.key}"> has no <Choice key="${choiceKey}">.`);
        continue;
      }
      ref.node.choice = `${ask.key}:${choiceKey}`;
    }
  }
  errors.sort((a, b) => a.line - b.line);
  warnings.sort((a, b) => a.line - b.line);
  return { nodes, errors, warnings };
}

function elementType(name: string): ElementType | null {
  const n = name.toLowerCase();
  return n in ELEMENTS ? (n as ElementType) : null;
}

/** Every node, items and the code in More included, depth first. */
export function walkVisual(nodes: VisualNode[], fn: (n: VisualNode | VisualItem | VisualChoice) => void): void {
  const visit = (n: VisualNode | VisualItem | VisualChoice) => {
    fn(n);
    if ('children' in n) n.children.forEach(visit);
    if ((n.type === 'card' || n.type === 'item') && n.more) for (const p of n.more.parts) if (p.type === 'code') visit(p);
  };
  nodes.forEach(visit);
}

export function formatIssues(issues: VisualIssue[]): string {
  return issues.map((i) => `line ${i.line}: ${i.message}`).join('\n');
}

/**
 * The generated parts of the components reference (`guide/components.md` fills them in): one line per element
 * with its attributes, the tones, the icons and the limits, all from the definitions the parser uses.
 */
export function describeVisualElements(allowAsk = true): { elements: string; tones: string; icons: string; limits: string } {
  const elements = Object.entries(VISUAL_ELEMENTS)
    .filter(([key]) => allowAsk || (key !== 'ask' && key !== 'choice'))
    .map(([, e]) => {
      const attrs = Object.entries(e.attrs as Record<string, string>).map(([name, what]) => `  - \`${name}\`: ${what}`);
      return [`- **\`<${e.tag}>\`** ${e.summary}`, ...(attrs.length ? attrs : ['  - No attributes.'])].join('\n');
    })
    .join('\n');
  const L = VISUAL_LIMITS;
  return {
    elements,
    tones: VISUAL_TONES.map((t) => `\`${t}\``).join(', '),
    icons: VISUAL_ICONS.join(', '),
    limits: `${L.depth} levels of boxes, trees ${L.treeDepth} deep, ${L.elements} elements, titles under ${L.title} characters, arrow labels under ${L.arrow}, at most ${L.rowChildren} children in a Row, ${L.codeLines} lines of Code, ${L.bars} bars, ${L.assumes} lines in Assumes`,
  };
}
