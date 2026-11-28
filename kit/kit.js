/*
 * The page kit's script (docs/pages-research.md 5.4). It upgrades the kit's two elements once the document is parsed.
 * It is part of every page, standalone copies included (src/bake.ts inlines it); Centurion's comment mode and host
 * messages are in bridge.js, which is never part of a standalone copy.
 *
 *   <c-visual>      shared visual markup drawn by kit/visual.js. Ask uses the page's answer store and bar: the reader
 *                   picks Choices or writes Other, with a remark beside a chosen one. "Recommended" is a label, never a
 *                   preselection. Each answer is { key, question, choices: [{ key, title }], other: string | null,
 *                   remarks: { [choiceKey]: string } }.
 *   <c-contents>    the page's h2 sections and questions, linked, with live question states.
 *   Everything else is plain HTML, styled by page.css alone.
 *
 *   With kit/highlight.js loaded first (the server adds it), pasted <pre><code class="language-ts"> is syntax
 *   highlighted; a baked copy carries the highlighted markup.
 *
 *   data-repo="name" and data-option="key" on any element set its data-hue: the repo's hue as the app shows it,
 *   or that option's hue. data-hue="n" means --id-n, as in the app; inside, var(--hue-bg) and var(--hue-fg).
 *
 * window.CenturionKit is the API the bridge and pages use: answers(), setAnswers(), answer(key, question, text)
 * (a page's own widget reports its answer; it goes to the host and into Copy answers like a decision's),
 * onChange(), exportText(), addExport(), loadFile, highlightCode(), bar, upgrade(), whenReady().
 */
(() => {
  'use strict';
  if (window.CenturionKit) return;

  /** The identity hue (data-hue, 0–5, meaning --id-n as in the app) of option A, B, C…: the order Mermaid uses too. */
  const OPTION_HUES = [3, 2, 5, 4, 0, 1];

  /** A repo's identity hue from its folder name or path: the same hash as repoHue in ui/src/status.ts. */
  function repoHue(name) {
    const folder = String(name ?? '').split(/[\\/]/).filter(Boolean).at(-1) ?? '';
    let h = 0;
    for (const c of folder.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return h % 6;
  }
  const STORE = 'c-page:' + (typeof location === 'undefined' ? '' : location.pathname);

  /* ---------- Small helpers ---------- */
  function h(tag, attrs = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'text') node.textContent = v;
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    node.append(...kids.filter((k) => k != null));
    return node;
  }
  const words = (node) => (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
  }
  function save(value) {
    try { localStorage.setItem(STORE, JSON.stringify(value)); } catch { /* sandboxed or private: the host keeps it */ }
  }

  /* ---------- Syntax highlighting (highlight.js from kit/highlight.js, when it is loaded) ---------- */
  // The same aliases as ui/src/highlight.ts, so a file looks the same in the Files panel and on a page.
  const LANG_ALIASES = {
    tsx: 'typescript', mts: 'typescript', cts: 'typescript', ts: 'typescript',
    jsx: 'javascript', mjs: 'javascript', cjs: 'javascript', js: 'javascript',
    htm: 'xml', html: 'xml', svg: 'xml', vue: 'xml', svelte: 'xml',
    ps1: 'powershell', psm1: 'powershell', yml: 'yaml', toml: 'ini', md: 'markdown', mdx: 'markdown',
    py: 'python', rb: 'ruby', rs: 'rust', sh: 'bash', cs: 'csharp',
  };
  const hljs = () => globalThis.hljs;

  /** A highlight.js language for a name or extension ("ts", "typescript"), or null. */
  function language(name) {
    if (!name || !hljs()) return null;
    const n = String(name).toLowerCase();
    const lang = LANG_ALIASES[n] ?? n;
    return hljs().getLanguage(lang) ? lang : null;
  }

  /** The language of a file, from its name. */
  function languageOf(file) {
    const name = String(file ?? '').replace(/\\/g, '/').split('/').at(-1).toLowerCase();
    if (name === 'dockerfile' || name.endsWith('.dockerfile')) return language('dockerfile');
    if (name === 'makefile') return language('makefile');
    return language(name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '');
  }

  /** Highlighted HTML for `text` (escaped by highlight.js), or null without a highlighter or a known language. */
  function highlight(text, lang) {
    lang = language(lang);
    if (!lang || text.length > 300_000) return null;
    try {
      return hljs().highlight(text, { language: lang, ignoreIllegals: true }).value;
    } catch {
      return null;
    }
  }

  /** Highlights pasted code: <pre><code class="language-ts"> with plain text only (not already highlighted). */
  function highlightPasted(scope) {
    for (const code of scope.querySelectorAll('pre > code[class*="language-"]')) {
      if (code.children.length) continue;
      const lang = /(?:^|\s)language-(\S+)/.exec(code.className)?.[1];
      const html = highlight(code.textContent, lang);
      if (html != null) code.innerHTML = html;
    }
  }

  /* ---------- State, change listeners, export ---------- */
  /**
   * The answers a standalone copy was saved with (src/bake.ts writes them as data above this script). They are the
   * page's choices until the reader changes them: what this browser kept wins only when it was kept from this copy.
   */
  function readSeed() {
    const raw = typeof document === 'undefined' ? '' : document.querySelector('script[data-c-answers]')?.textContent;
    if (!raw) return null;
    try {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? { raw, list } : null;
    } catch {
      return null;
    }
  }
  const seed = readSeed();
  const kept = load();
  const seeding = seed != null && kept.seed !== seed.raw;
  const stored = seeding ? {} : kept;
  const state = { answers: Object.assign(Object.create(null), stored.answers) }; // key -> { chosen, other, remarks }
  /** Answers from the page's own widgets, set with CenturionKit.answer(): key -> { key, question, text }. */
  const custom = new Map(Object.entries(stored.custom ?? {}));
  const decisions = []; // the open questions: { heading, key, question, options: [{ key, title, hue }] }
  const settledDecisions = []; // the same, for questions answered in an earlier version
  const contents = []; // refresh functions of the <c-contents> blocks
  const listeners = new Set();
  const exporters = [];
  const readyFns = [];
  let ready = false;

  function emit(quiet = false) {
    save({ answers: state.answers, custom: Object.fromEntries(custom), seed: seed?.raw });
    const list = answers();
    if (!quiet) for (const fn of listeners) fn(list);
    bar.refresh();
    for (const fn of contents) fn();
  }

  function answerOf(d) {
    const s = state.answers[d.key];
    const chosen = d.options.filter((o) => s.chosen.includes(o.key));
    const other = s.otherSelected ? (s.other ?? '').trim() || null : null;
    if (!chosen.length && !other) return null;
    const remarks = Object.fromEntries(chosen.flatMap((o) => {
      const r = Object.hasOwn(s.remarks, o.key) ? s.remarks[o.key].trim() : '';
      return r ? [[o.key, r]] : [];
    }));
    return {
      key: d.key,
      question: d.question,
      choices: chosen.map((o) => ({ key: o.key, title: o.title })),
      other,
      remarks,
    };
  }

  let submittedAnswers = new Map();
  const reopenedAnswers = new Set();

  /** The host folds only the exact answers it sent. A newer draft in the frame stays open. */
  function setSubmittedAnswers(submitted) {
    const next = new Map(Object.entries(submitted ?? {}));
    for (const [key, value] of next) {
      if (submittedAnswers.get(key) !== value) reopenedAnswers.delete(key);
    }
    submittedAnswers = next;
    for (const [figure, sync] of visualQuestions) sync(figure);
  }

  /** The answered decisions in page order, then the page's own widgets' answers ({ key, question, text }). */
  function answers() {
    return [...decisions.map(answerOf).filter(Boolean), ...custom.values()];
  }

  /** A custom widget's answer; an empty text clears it. A repeated key replaces the earlier answer. */
  function answer(key, question, text) {
    key = String(key ?? '').trim();
    if (!key) return;
    const value = String(text ?? '').trim();
    if (value) custom.set(key, { key, question: String(question ?? key).trim(), text: value });
    else custom.delete(key);
    bar.need();
    emit();
  }

  /**
   * Puts answers back (from the host after a reload); decisions not in the list are cleared. Change listeners
   * are not called, so the host doesn't get its own answers back.
   */
  function setAnswers(list) {
    const byKey = new Map((list ?? []).map((a) => [a.key, a]));
    custom.clear();
    for (const a of list ?? []) if (typeof a?.text === 'string' && a.key) custom.set(a.key, { key: a.key, question: a.question ?? a.key, text: a.text });
    for (const d of decisions) {
      const a = byKey.get(d.key);
      const keys = new Set((a?.choices ?? []).map((c) => (typeof c === 'string' ? c : c.key)));
      const s = state.answers[d.key]; // mutated in place: the renderer's host reads it
      s.chosen = d.options.filter((o) => keys.has(o.key)).map((o) => o.key);
      s.other = a?.other ?? '';
      s.otherSelected = a?.other != null;
      s.remarks = { ...(a?.remarks ?? {}) };
    }
    for (const [figure, sync] of visualQuestions) sync(figure);
    emit(true);
  }

  function exportText() {
    const title = words(document.querySelector('h1')) || document.title || 'This page';
    const lines = [];
    if (decisions.length) {
      lines.push(`${title}: my answers`);
      for (const d of decisions) {
        const a = answerOf(d);
        if (!a) { lines.push(`- ${d.question}: not answered`); continue; }
        const parts = a.choices.map((c) => (a.remarks[c.key] ? `${c.title} (remark: ${a.remarks[c.key]})` : c.title));
        if (a.other != null) parts.push(`Other: ${a.other || '(not described)'}`);
        lines.push(`- ${d.question}: ${parts.join('; ')}`);
      }
    }
    if (custom.size) {
      if (!lines.length) lines.push(`${title}: my answers`);
      for (const a of custom.values()) lines.push(`- ${a.question}: ${a.text}`);
    }
    for (const fn of exporters) {
      const more = fn();
      if (more) lines.push(...(lines.length ? [''] : [`${title}`]), more);
    }
    return lines.join('\n');
  }

  /* ---------- The quiet bar: answered count and Copy answers ---------- */
  const bar = {
    node: null,
    hosted: false,
    counts: [],
    slot: null,
    copyButton: null,
    wanted: false,
    /** Asks for the bar (a page with decisions, or the bridge without a host). */
    need() { this.wanted = true; this.refresh(); },
    /** With a host the bar stays hidden: the host's own chips take its place. */
    setHosted(value) { this.hosted = value; this.refresh(); },
    /** Adds a part (the bridge's mode switch) before Copy answers. */
    add(node) { this.build(); this.slot.append(node); },
    build() {
      if (this.node) return;
      this.slot = h('span', { class: 'c-bar-slot', style: 'display:contents' });
      this.copyButton = h('button', { type: 'button', text: 'Copy answers' });
      this.copyButton.addEventListener('click', () => copy());
      this.countNode = h('span', { class: 'c-bar-count', 'aria-live': 'polite' });
      this.fallback = h('textarea', { class: 'c-copy-fallback', rows: 6, readonly: true, hidden: true, 'aria-label': 'Answers to copy' });
      this.node = h('div', { class: 'c-bar', 'data-kit': '', 'data-bridge': '', role: 'region', 'aria-label': 'Answers' },
        h('div', { class: 'c-bar-inner' }, this.countNode, this.slot, this.copyButton), this.fallback);
      document.body.append(this.node);
    },
    refresh() {
      if (!ready) return;
      const show = this.wanted && !this.hosted;
      if (!show) {
        if (this.node) this.node.hidden = true;
        document.documentElement.removeAttribute('data-c-bar');
        return;
      }
      this.build();
      this.node.hidden = false;
      document.documentElement.setAttribute('data-c-bar', '');
      this.countNode.replaceChildren();
      const parts = this.counts.map((fn) => fn()).filter(Boolean);
      parts.forEach((p, i) => {
        if (i) this.countNode.append(' · ');
        this.countNode.append(p);
      });
    },
  };
  bar.counts.push(() => {
    if (!decisions.length) return null;
    const b = h('b', { text: `${decisions.filter(answerOf).length} of ${decisions.length}` });
    const span = h('span', {}, b, ' answered');
    return span;
  });

  async function copy() {
    const text = exportText();
    try {
      await navigator.clipboard.writeText(text);
      bar.copyButton.textContent = 'Copied';
      setTimeout(() => { bar.copyButton.textContent = 'Copy answers'; }, 1600);
    } catch {
      bar.fallback.hidden = false;
      bar.fallback.value = text;
      bar.fallback.focus();
      bar.fallback.select();
    }
  }

  /* ---------- <c-contents> ---------- */
  /**
   * The page's h2 sections, linked; a question's row also shows its state (Open, Answered, Settled) and follows
   * the reader's choices. The kit writes the list, so it never goes stale across versions.
   */
  function upgradeContents(root) {
    const used = new Set();
    const slug = (text) => {
      const base = 'c-s-' + (text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'section');
      let id = base;
      for (let n = 2; used.has(id) || document.getElementById(id); n++) id = `${base}-${n}`;
      used.add(id);
      return id;
    };
    const rows = [];
    for (const heading of document.body.querySelectorAll('h2, [data-c-ask]')) {
      if (heading.closest('c-contents, [data-bridge]') || (!heading.hasAttribute('data-c-ask') && heading.closest('[data-kit]'))) continue;
      heading.id ||= slug(words(heading));
      const link = h('a', { href: '#' + heading.id, text: words(heading) });
      link.addEventListener('click', (e) => {
        e.preventDefault();
        heading.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
      const mark = h('span', { class: 'v-state', 'data-kit': '' });
      const d = decisions.find((q) => q.heading === heading);
      const settled = settledDecisions.some((q) => q.heading === heading);
      rows.push({ d, settled, mark, row: h('li', {}, link, d || settled ? mark : null) });
    }
    const refresh = () => {
      for (const r of rows) {
        const [word, hue] = r.settled ? ['Settled', 'done'] : r.d ? (answerOf(r.d) ? ['Answered', 'running'] : ['Open', 'waiting']) : [null, null];
        if (!word) continue;
        r.mark.textContent = word;
        r.mark.setAttribute('data-state', hue);
      }
    };
    root.replaceChildren(h('nav', { 'aria-label': 'On this page', 'data-kit': '' }, h('ol', { 'data-kit': '' }, ...rows.map((r) => r.row))));
    contents.push(refresh);
    refresh();
  }

  /* ---------- Files, for Code excerpts of a page that wasn't baked ---------- */
  function rootUrl() {
    const meta = document.querySelector('meta[name="c-root"]')?.getAttribute('content');
    return new URL(meta ? meta.replace(/\/?$/, '/') : './', document.baseURI);
  }

  /* ---------- <c-visual> ---------- */
  /**
   * The same markup as a ```visual block in a reply, drawn by the shared renderer (kit/visual.js, from
   * src/visualrender.ts). The server and the bake put the markup in a <script type="text/x-visual"> inside the
   * element (wrapVisuals in src/pagevisual.ts), so the browser doesn't read its tags as HTML; a baked copy also carries
   * the highlighted lines of its Code elements (<script type="application/json" data-c-code>, by markup line).
   * Links go out as a `c-visual` event on the element (the bridge sends them to the host); without a host only web
   * links work.
   */
  function visualSource(root) {
    const script = root.querySelector(':scope > script[type="text/x-visual"]');
    if (script) return script.textContent.replace(/<\\(\/script|!--)/gi, '<$1');
    return root.textContent;
  }

  let visualStyle = false;
  const visualQuestions = new Map();
  function upgradeVisual(root) {
    const V = globalThis.CenturionVisual;
    const markup = visualSource(root);
    if (!V) {
      root.replaceChildren(h('pre', { class: 'c-visual-source', 'data-kit': '', text: markup.trim() }));
      return;
    }
    if (!visualStyle) {
      visualStyle = true;
      document.head.append(h('style', { 'data-kit': '', 'data-c-visual': '', text: V.css }));
    }
    let baked = {};
    const data = root.querySelector(':scope > script[data-c-code]');
    try { baked = JSON.parse(data?.textContent || '{}'); } catch { /* drawn without */ }
    const hosted = window.parent !== window;
    const questions = new Map(); // the open questions this figure holds, by key
    const host = {
      describeLink: (link) => (hosted || /^https?:\/\//.test(link) ? V.defaultLinkInfo(link) : null),
      onEvent(event) {
        if (event.type === 'answer' && questions.has(event.key)) {
          Object.assign(state.answers[event.key], { chosen: event.choices, other: event.text, otherSelected: event.other, remarks: event.remarks });
          emit();
          return true;
        }
        if (event.type === 'edit-answer' && questions.has(event.key)) {
          reopenedAnswers.add(event.key);
          V.syncVisualQuestions(figure);
          return true;
        }
        const e = new CustomEvent('c-visual', { detail: event, bubbles: true, cancelable: true });
        root.dispatchEvent(e);
        return e.defaultPrevented;
      },
      highlight: (text, hint) => highlightCode(text, hint),
      codeHtml: (code) => baked.code?.[V.visualCodeKey?.(code)] ?? baked[code.line] ?? null,
      imageUrl: (file) => Object.hasOwn(baked.images ?? {}, file) ? baked.images[file] : null,
      loadFile: data || document.documentElement.dataset.cEmbed === 'reply' ? undefined : (file) => Kit.loadFile(file),
      pageQuestion(ask, heading) {
        heading.setAttribute('data-c-ask', ask.key);
        const options = ask.children.map(({ key, title }, i) => ({ key, title, hue: OPTION_HUES[i % 6] }));
        const d = { heading, key: ask.key, question: words(heading), options };
        if (ask.settled) { settledDecisions.push(d); return; }
        if (decisions.some((q) => q.key === d.key)) return;
        decisions.push(d);
        questions.set(d.key, d);
        // What this browser kept, filled out.
        const s = (state.answers[d.key] ??= {});
        s.chosen ??= [];
        s.other ??= '';
        s.otherSelected ??= false;
        s.remarks ??= {};
      },
      question(key) {
        const d = questions.get(key);
        if (!d) return undefined;
        const s = state.answers[key];
        const submitted = submittedAnswers.get(key);
        const folded = submitted && !reopenedAnswers.has(key) && submitted === JSON.stringify(answerOf(d));
        return { mode: folded ? 'answered' : 'open', choices: s.chosen, text: s.other, other: s.otherSelected, remarks: s.remarks };
      },
    };
    const figure = V.renderVisual(markup, { block: true, host });
    root.replaceChildren(figure);
    // Every figure: one that only shows options (choice="ask:key") or a settled question finds its elements on the sync too.
    if (V.syncVisualQuestions) visualQuestions.set(figure, V.syncVisualQuestions);
  }

  /** Highlighted HTML for code in a language, else the file's, or null. */
  function highlightCode(text, hint = {}) {
    const lang = language(hint.lang) ?? (hint.file ? languageOf(hint.file) : null);
    return lang ? highlight(text, lang) : null;
  }

  /* ---------- Mermaid (the panel draws; tabs and exports already have static markup) ---------- */
  const diagrams = new Map();
  const pendingDiagrams = new Set();
  const drawnFns = [];
  let diagramTheme;
  let diagramRequest;

  function upgradeDiagram(pre) {
    const key = pre.dataset.cMermaidKey;
    const root = document.createElement('div');
    for (const { name, value } of pre.attributes) {
      if (name !== 'data-c-mermaid-key') root.setAttribute(name, value);
    }
    root.setAttribute('data-c-mermaid', '');
    root.setAttribute('data-note', '');
    const status = Object.assign(document.createElement('p'), { className: 'c-mermaid-status', textContent: 'Drawing the diagram…' });
    status.setAttribute('role', 'status');
    const viewport = Object.assign(document.createElement('div'), { className: 'c-mermaid-viewport', hidden: true });
    const code = Object.assign(document.createElement('code'), { textContent: pre.textContent });
    pre.replaceWith(root);
    pre.removeAttribute('data-c-mermaid-key');
    pre.removeAttribute('id');
    pre.replaceChildren(code);
    pre.hidden = true;
    root.append(status, viewport, pre);
    diagrams.set(key, { source: code.textContent.trim(), status, viewport, pre });
    pendingDiagrams.add(key);
  }

  function requestDiagrams(theme) {
    if (!diagrams.size || diagramTheme === theme || (theme !== 'light' && theme !== 'dark')) return null;
    diagramTheme = theme;
    diagramRequest = crypto.getRandomValues(new Uint32Array(4)).join('-');
    for (const key of diagrams.keys()) pendingDiagrams.add(key);
    return { request: diagramRequest, theme, diagrams: [...diagrams].map(([key, { source }]) => ({ key, source })) };
  }

  function receiveDiagram({ request, key, svg, error }) {
    if (request !== diagramRequest || !pendingDiagrams.delete(key)) return;
    const { status, viewport, pre } = diagrams.get(key);
    if (typeof svg === 'string') {
      viewport.innerHTML = svg;
      const width = viewport.firstElementChild?.viewBox?.baseVal.width ?? 0;
      viewport.style.setProperty('--natural', `${Math.ceil(width)}px`);
      viewport.hidden = false;
      status.hidden = true;
      pre.hidden = true;
    } else {
      viewport.replaceChildren();
      viewport.hidden = true;
      status.textContent = `Could not draw the diagram. ${error || ''}`.trim();
      status.hidden = false;
      pre.hidden = false;
    }
    if (!pendingDiagrams.size) for (const fn of drawnFns.splice(0)) fn();
  }

  /* ---------- Identity hues on the page's own elements ---------- */
  /**
   * data-repo="auth" (a folder name or path) gets the repo's hue as the app shows it; data-option="memory" (or
   * "cache:memory", decision key first, when two decisions share an option key) gets that option's hue. Both set
   * data-hue, so var(--hue-bg) and var(--hue-fg) work inside. An explicit data-hue wins.
   */
  function applyHues(scope) {
    for (const n of scope.querySelectorAll('[data-repo]:not([data-hue])')) n.setAttribute('data-hue', String(repoHue(n.dataset.repo)));
    for (const n of scope.querySelectorAll('[data-option]:not([data-hue])')) {
      const [dkey, okey] = n.dataset.option.includes(':') ? n.dataset.option.split(':') : [null, n.dataset.option];
      for (const d of [...decisions, ...settledDecisions]) {
        if (dkey && d.key !== dkey) continue;
        const o = d.options.find((x) => x.key === okey);
        if (o) { n.setAttribute('data-hue', String(o.hue)); break; }
      }
    }
  }

  /* ---------- Upgrade and start ---------- */
  function upgrade(scope = document) {
    const fresh = (sel) => [...scope.querySelectorAll(sel)].filter((n) => !n.hasAttribute('data-kit-ready'));
    for (const n of fresh('c-visual')) { n.setAttribute('data-kit-ready', ''); upgradeVisual(n); }
    // Questions find the elements that show their options (data-choice, or choice="…" in another figure) once all are drawn.
    for (const [figure, sync] of visualQuestions) sync(figure);
    for (const n of fresh('pre.mermaid[data-c-mermaid-key]')) upgradeDiagram(n);
    decisions.sort((a, b) => a.heading.compareDocumentPosition(b.heading) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    for (const n of fresh('c-contents')) { n.setAttribute('data-kit-ready', ''); upgradeContents(n); }
    applyHues(scope);
    highlightPasted(scope);
    if (decisions.length) bar.wanted = true;
    bar.refresh();
  }

  const Kit = {
    version: 1,
    /** Reads a file for a Code excerpt. The default fetches relative to the page's root. */
    loadFile: async (file) => {
      const res = await fetch(new URL(file, rootUrl()));
      if (!res.ok) throw new Error(String(res.status));
      return res.text();
    },
    highlight,
    highlightCode,
    repoHue,
    answers,
    setAnswers,
    setSubmittedAnswers,
    answer,
    /** fn(answers) after every change; returns an unsubscribe function. */
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    exportText,
    /** fn() returns more text for Copy answers (the bridge's notes), or ''. */
    addExport(fn) { exporters.push(fn); },
    decisions: () => decisions.map((d) => ({ key: d.key, question: d.question })),
    bar,
    upgrade,
    mermaid: {
      any: () => diagrams.size > 0,
      request: requestDiagrams,
      receive: receiveDiagram,
      whenDrawn(fn) { if (pendingDiagrams.size) drawnFns.push(fn); else fn(); },
    },
    /** Runs fn once the page is upgraded. */
    whenReady(fn) { if (ready) fn(); else readyFns.push(fn); },
  };
  window.CenturionKit = Kit;

  if (typeof document === 'undefined') return; // loaded for its highlighting helpers (src/bake.ts)
  const start = () => {
    ready = true;
    upgrade(document);
    if (seeding) setAnswers(seed.list);
    if (custom.size) bar.need();
    for (const fn of readyFns.splice(0)) fn();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
