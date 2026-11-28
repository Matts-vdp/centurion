/*
 * The page kit's components (docs/pages-research.md 5.4). Plain HTML tags the agent writes; this script upgrades
 * them once the document is parsed. It is part of every page, standalone copies included (src/bake.ts inlines it);
 * Centurion's comment mode and host messages are in bridge.js, which is never part of a standalone copy.
 *
 *   <c-visual>      shared visual markup drawn by kit/visual.js. Ask uses the page's answer store and bar.
 *   <c-contents>    the page's h2 sections and questions, linked, with live question states.
 *   Plain blocks need only page.css: p.c-lede, dl.c-facts, ol.c-assume, dl.c-risks, table.c-compare and span.c-state.
 *
 * Legacy tags used by saved pages:
 *   <c-decision key recommend [multiple] [layout="columns"]>   an <h2> question, an optional <p>, and options:
 *     <c-option key title>                                     outlined tiles with a letter in the option's hue
 *       <c-fact name>inline HTML</c-fact>                       facts aligned under the title (across, in columns)
 *       <c-sketch><svg>…</svg></c-sketch>                       optional; s-fill, s-line, s-dot, s-text get the hue
 *   The kit adds Other (a text field; typing selects it) and "Add a remark" inside a chosen option.
 *   "Recommended" is a label, never a preselection. Each decision's answer is
 *   { key, question, choices: [{ key, title }], other: string | null, remarks: { [optionKey]: string } }.
 *   settled="key[,key]" (or the answer in words) shows an answered decision as one Settled line, with no inputs.
 *
 *   <c-steps>       elements with data-step="n" inside are ghosted until step n (data-current while it is the
 *                   step); <c-step> children are the captions in order. The kit adds Back, Next, dots and
 *                   Show all (the whole picture and every caption as a numbered list).
 *   <c-linked>      elements with the same data-link light up together on hover and focus.
 *   <c-code file lines="10-24" mark="12,14-15" [links="12=read,14-15=check"]>
 *                   those lines of the file, numbered, marked lines tinted, the path above. `links` gives lines a
 *                   data-link for a surrounding <c-linked>. Files load through CenturionKit.loadFile (relative to
 *                   <meta name="c-root">, else to the page). A baked copy carries the lines (data-baked).
 *
 *   With kit/highlight.js loaded first (the server adds it), <c-code> lines and pasted
 *   <pre><code class="language-ts"> are syntax highlighted; a baked copy carries the highlighted markup.
 *
 *   data-repo="name" and data-option="key" on any element set its data-hue: the repo's hue as the app shows it,
 *   or that option's hue. data-hue="n" means --id-n, as in the app; inside, var(--hue-bg) and var(--hue-fg).
 *
 * window.CenturionKit is the API the bridge and pages use: answers(), setAnswers(), answer(key, question, text)
 * (a page's own widget reports its answer; it goes to the host and into Copy answers like a decision's),
 * onChange(), exportText(), addExport(), loadFile, codeMarkup(), highlightCode(), bar, upgrade(), whenReady().
 */
(() => {
  'use strict';
  if (window.CenturionKit) return;

  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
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
  const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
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

  /** Splits highlighted HTML into lines, closing the spans open at each line end and reopening them on the next. */
  function splitLines(html) {
    const lines = [];
    const open = [];
    let line = '';
    for (const part of html.split(/(<[^>]+>)/)) {
      if (part.startsWith('</')) { open.pop(); line += part; }
      else if (part.startsWith('<')) { open.push(part); line += part; }
      else {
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

  /** Removes the first `count` whitespace characters of a highlighted line's text, keeping its tags. */
  function dedentHtml(html, count) {
    let out = '';
    let i = 0;
    while (i < html.length && count > 0) {
      if (html[i] === '<') {
        const end = html.indexOf('>', i);
        out += html.slice(i, end + 1);
        i = end + 1;
      } else if (html[i] === ' ' || html[i] === '\t') { i++; count--; }
      else break;
    }
    return out + html.slice(i);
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

  /* ---------- Line specs: "10-24", "12,14-15" ---------- */
  function parseRange(spec) {
    const m = /^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*$/.exec(spec ?? '');
    if (!m) return null;
    const from = Number(m[1]);
    const to = Math.max(from, Number(m[2] ?? m[1]));
    return { from, to };
  }
  function parseSet(spec) {
    const set = new Set();
    for (const part of (spec ?? '').split(',')) {
      const r = parseRange(part);
      if (r) for (let n = r.from; n <= Math.min(r.to, r.from + 5000); n++) set.add(n);
    }
    return set;
  }
  function parseLinks(spec) {
    const map = new Map();
    for (const part of (spec ?? '').split(',')) {
      const [lines, name] = part.split('=');
      if (!name?.trim()) continue;
      for (const n of parseSet(lines)) map.set(n, name.trim());
    }
    return map;
  }

  /**
   * The inner markup of a <c-code> for `text` (the whole file). Pure, so src/bake.ts produces the same lines
   * (scripts/test-bake.mjs compares the two).
   */
  function codeMarkup(file, text, spec = {}) {
    const all = String(text).replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
    const range = parseRange(spec.lines) ?? { from: 1, to: all.length };
    const from = Math.min(range.from, all.length);
    const to = Math.min(range.to, all.length);
    const lines = all.slice(from - 1, to);
    const indents = lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)[0].length);
    const pad = indents.length ? Math.min(...indents) : 0;
    const marks = parseSet(spec.mark);
    const links = parseLinks(spec.links);
    const digits = String(to).length;
    // Highlight the whole file, so a comment or string that starts above the excerpt still colours its lines.
    const lit = highlight(all.join('\n'), languageOf(file));
    const litLines = lit == null ? null : splitLines(lit);
    const coloured = litLines?.length === all.length ? litLines.slice(from - 1, to) : null;
    const rows = lines.map((line, i) => {
      const n = from + i;
      const link = links.get(n);
      const text = line.slice(pad);
      // The line's indent in columns (tabs are 2), so a wrapped line continues under its own code, a bit further in.
      const indent = [.../^[ \t]*/.exec(text)[0]].reduce((w, c) => w + (c === '\t' ? 2 : 1), 0);
      const attrs = `data-line="${n}"${marks.has(n) ? ' data-mark' : ''}${link ? ` data-link="${escapeHtml(link)}" tabindex="0"` : ''}`;
      const body = coloured ? dedentHtml(coloured[i], pad) : escapeHtml(text);
      return `<div ${attrs}><i>${n}</i><span${indent ? ` style="--i:${indent}ch"` : ''}>${body}</span></div>`;
    });
    return (
      `<div class="c-code-head" data-kit><code>${escapeHtml(file)}</code><span>${from}–${to}</span></div>` +
      `<div class="c-code-lines" data-kit><div class="c-code-body" data-kit style="--c-num:calc(${digits}ch + 20px)">${rows.join('')}</div></div>`
    );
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
  const decisions = []; // { root, key, question, options: [{ key, title, node, input }], other, otherText }
  const settledDecisions = []; // { root, key, options: [{ key, node }] }: answered in an earlier version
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
    const s = state.answers[d.key] ?? {};
    const chosen = d.options.filter((o) => d.visual ? s.chosen.includes(o.key) : o.input.checked);
    const otherChosen = d.visual ? s.otherSelected : d.other.input.checked;
    const other = otherChosen ? (d.visual ? s.other : d.otherText.value).trim() : null;
    if (!chosen.length && (d.visual ? !other : !otherChosen)) return null;
    const remarks = Object.fromEntries(chosen.flatMap((o) => {
      const r = Object.hasOwn(s.remarks ?? {}, o.key) ? s.remarks[o.key].trim() : '';
      return r ? [[o.key, r]] : [];
    }));
    return {
      key: d.key,
      question: d.question,
      choices: chosen.map((o) => ({ key: o.key, title: o.title })),
      other: d.visual ? other || null : other,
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
      const s = state.answers[d.key]; // mutated in place: the option rows hold on to it
      s.chosen = d.options.filter((o) => keys.has(o.key)).map((o) => o.key);
      s.other = a?.other ?? '';
      s.remarks = { ...(a?.remarks ?? {}) };
      if (d.visual) {
        s.otherSelected = a?.other != null;
        continue;
      }
      for (const o of d.options) o.input.checked = keys.has(o.key);
      d.other.input.checked = a?.other != null;
      d.otherText.value = s.other;
      if (d.other.input.checked) s.chosen.push('other');
      for (const [okey, r] of d.remarkInputs ?? []) {
        r.input.value = s.remarks[okey] ?? '';
        r.show(Boolean(r.input.value));
      }
      syncDecision(d);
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

  /* ---------- Legacy <c-decision> ---------- */
  function upgradeDecision(root, index) {
    if (root.hasAttribute('settled')) return upgradeSettled(root);
    const key = root.getAttribute('key') || `decision-${index + 1}`;
    const multiple = root.hasAttribute('multiple');
    const recommend = root.getAttribute('recommend');
    const heading = root.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4');
    const question = words(heading) || key;
    const optionNodes = [...root.querySelectorAll(':scope > c-option')];
    const name = `c-d-${key}`;
    const s = (state.answers[key] ??= { chosen: [], other: '', remarks: {} });
    s.remarks ??= {};

    const list = h('div', { class: 'c-options', role: multiple ? 'group' : 'radiogroup', 'data-kit': '' });
    if (heading) {
      heading.id ||= `c-q-${key}`;
      list.setAttribute('aria-labelledby', heading.id);
    }
    if (optionNodes.length) optionNodes[0].before(list);
    else root.append(list);

    const sketches = optionNodes.some((o) => o.querySelector(':scope > c-sketch'));
    if (sketches) root.setAttribute('data-sketches', '');
    const factNames = [];
    for (const o of optionNodes) {
      for (const f of o.querySelectorAll(':scope > c-fact')) {
        const n = f.getAttribute('name') ?? '';
        if (!factNames.includes(n)) factNames.push(n);
      }
    }

    const hasMore = optionNodes.some((o) => [...o.childNodes].some((n) =>
      !(n.nodeType === 1 && (n.localName === 'c-fact' || n.localName === 'c-sketch')) && !(n.nodeType !== 1 && !n.textContent.trim())));
    const d = { root, key, question, options: [], other: null, otherText: null, multiple };
    optionNodes.forEach((node, i) => {
      const okey = node.getAttribute('key') || String(i + 1);
      const title = node.getAttribute('title') || words(node).slice(0, 60) || okey;
      const input = h('input', { type: multiple ? 'checkbox' : 'radio', name, value: okey, class: 'c-opt-input', 'data-kit': '', 'aria-label': title });
      input.checked = s.chosen.includes(okey);
      node.setAttribute('data-hue', String(OPTION_HUES[i % 6]));
      const sketch = node.querySelector(':scope > c-sketch') ?? (sketches ? h('c-sketch', { 'data-kit': '', 'aria-hidden': 'true' }) : null);
      const facts = [...node.querySelectorAll(':scope > c-fact')];
      const rest = [...node.childNodes].filter((n) => n !== sketch && !facts.includes(n) && !(n.nodeType === 3 && !n.textContent.trim()));

      const head = h('div', { class: 'c-opt-head', 'data-kit': '' },
        h('span', { class: 'c-letter', 'aria-hidden': 'true', text: LETTERS[i] ?? String(i + 1) }),
        h('span', { class: 'c-opt-title', text: title }),
        okey === recommend ? h('span', { class: 'c-rec', text: 'Recommended' }) : null);
      const factsBox = h('div', { class: 'c-opt-facts', 'data-kit': '' });
      for (const fname of factNames) {
        const f = facts.find((x) => (x.getAttribute('name') ?? '') === fname);
        if (f) {
          const value = h('span', { class: 'c-fact-value', 'data-kit': '' });
          value.append(...f.childNodes);
          f.append(h('span', { class: 'c-fact-name', 'data-kit': '', text: fname }), value);
          factsBox.append(f);
        } else {
          factsBox.append(h('c-fact', { 'data-kit': '', name: fname },
            h('span', { class: 'c-fact-name', text: fname }), h('span', { class: 'c-fact-missing', text: '—' })));
        }
      }
      const more = h('div', { class: 'c-opt-more', 'data-kit': '' });
      more.append(...rest);
      const remark = remarkRow(d, okey, title);
      const body = h('div', { class: 'c-opt-body', 'data-kit': '' }, head, factNames.length ? factsBox : null, hasMore ? more : null, remark);
      node.replaceChildren(...[input, sketch, body].filter(Boolean));
      list.append(node);
      wireOption(node, input);
      d.options.push({ key: okey, title, node, input });
    });

    // Other: always there, a text field that selects it when typed in.
    const otherInput = h('input', { type: multiple ? 'checkbox' : 'radio', name, value: 'other', class: 'c-opt-input', 'data-kit': '', 'aria-label': 'Other' });
    const otherText = h('input', { type: 'text', class: 'c-other-text', placeholder: 'Describe it', 'aria-label': 'Other answer', 'data-kit': '' });
    otherInput.checked = s.chosen.includes('other');
    otherText.value = s.other ?? '';
    const other = h('c-option', { key: 'other', 'data-other': '', 'data-kit': '' }, otherInput,
      h('div', { class: 'c-opt-body', 'data-kit': '' },
        h('div', { class: 'c-opt-head', 'data-kit': '' }, h('span', { class: 'c-opt-title', text: 'Other' }), otherText)));
    list.append(other);
    wireOption(other, otherInput);
    otherText.addEventListener('input', () => {
      if (otherText.value.trim() && !otherInput.checked) {
        otherInput.checked = true;
        otherInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      s.other = otherText.value;
      emit();
    });
    d.other = { key: 'other', title: 'Other', node: other, input: otherInput };
    d.otherText = otherText;

    root.style.setProperty('--c-count', String(optionNodes.length));
    root.style.setProperty('--c-rows', String((sketches ? 1 : 0) + 1 + factNames.length + (hasMore ? 1 : 0) + 1));
    root.setAttribute('data-count', String(optionNodes.length));
    if (root.getAttribute('layout') === 'columns' && optionNodes.length >= 2 && optionNodes.length <= 3) {
      const min = optionNodes.length === 3 ? 600 : 400;
      const fit = () => root.toggleAttribute('data-cols', root.clientWidth >= min);
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(root);
      fit();
    }

    root.addEventListener('change', (e) => {
      if (!e.target.matches?.('.c-opt-input')) return;
      s.chosen = [...d.options, d.other].filter((o) => o.input.checked).map((o) => o.key);
      syncDecision(d);
      emit();
    });
    decisions.push(d);
    syncDecision(d);
  }

  /**
   * <c-decision settled="memory">: an answered question, shown as one line under its heading (Settled, the letter
   * and title of each chosen option). A value that is not a list of option keys is the answer in words. The rest
   * of the decision stays in the source but is hidden, and it is no longer a question: no inputs, no answer.
   */
  function upgradeSettled(root) {
    const key = root.getAttribute('key') || '';
    const value = (root.getAttribute('settled') ?? '').trim();
    const optionNodes = [...root.querySelectorAll(':scope > c-option')];
    const keys = optionNodes.map((o, i) => o.getAttribute('key') || String(i + 1));
    optionNodes.forEach((o, i) => o.setAttribute('data-hue', String(OPTION_HUES[i % 6])));
    const parts = value.split(',').map((p) => p.trim()).filter(Boolean);
    const picked = parts.length && parts.every((p) => keys.includes(p)) ? parts : null;
    const line = h('p', { class: 'c-settled-line', 'data-kit': '' }, h('span', { class: 'c-state', 'data-state': 'done', text: 'Settled' }));
    if (picked) {
      for (const k of picked) {
        const i = keys.indexOf(k);
        line.append(h('span', { class: 'c-settled-pick', 'data-kit': '' },
          h('span', { class: 'c-letter', 'data-hue': String(OPTION_HUES[i % 6]), 'aria-hidden': 'true', text: LETTERS[i] ?? String(i + 1) }),
          h('span', { text: optionNodes[i].getAttribute('title') || k })));
      }
    } else if (value) {
      line.append(h('span', { class: 'c-settled-pick', 'data-kit': '', text: value }));
    }
    const heading = root.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4');
    if (heading) {
      if (key) heading.id ||= `c-q-${key}`;
      heading.after(line);
    } else root.prepend(line);
    root.setAttribute('data-settled', '');
    settledDecisions.push({ root, key, options: optionNodes.map((node, i) => ({ key: keys[i], node })) });
  }

  function wireOption(node, input) {
    node.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.target === input) return;
      if (e.target.closest('input, textarea, select, button, a, summary, label')) return;
      const sel = window.getSelection?.();
      if (sel && !sel.isCollapsed && node.contains(sel.anchorNode)) return; // selecting text, not choosing
      input.click();
    });
  }

  function syncDecision(d) {
    for (const o of [...d.options, d.other]) o.node.toggleAttribute('data-chosen', o.input.checked);
  }

  function remarkRow(d, okey, title) {
    const s = state.answers[d.key];
    const button = h('button', { type: 'button', class: 'c-link-button', text: 'Add a remark' });
    const input = h('input', { type: 'text', placeholder: 'Your remark', 'aria-label': `Remark on ${title}` });
    input.value = s.remarks[okey] ?? '';
    const show = (field) => { input.hidden = !field; button.hidden = field; };
    show(Boolean(input.value));
    button.addEventListener('click', () => { show(true); input.focus(); });
    input.addEventListener('input', () => { s.remarks[okey] = input.value; emit(); });
    input.addEventListener('blur', () => { if (!input.value.trim()) show(false); });
    d.remarkInputs ??= new Map();
    d.remarkInputs.set(okey, { input, show });
    return h('div', { class: 'c-remark', 'data-kit': '' }, button, input);
  }

  /* ---------- <c-steps> ---------- */
  function upgradeSteps(root) {
    const captions = [...root.querySelectorAll(':scope > c-step')];
    const targets = [...root.querySelectorAll('[data-step]')];
    const total = Math.max(captions.length, ...targets.map((t) => Number(t.dataset.step) || 0), 1);
    const dots = h('div', { class: 'c-dots', 'aria-hidden': 'true' });
    for (let i = 0; i < total; i++) dots.append(h('i'));
    const count = h('span', { class: 'c-step-count' });
    const back = h('button', { type: 'button', text: 'Back' });
    const next = h('button', { type: 'button', text: 'Next' });
    // Show all: the whole picture and every caption as a numbered list, for a reader who doesn't step.
    const all = h('button', { type: 'button', class: 'c-link-button c-steps-all', 'aria-pressed': 'false', text: 'Show all' });
    const text = h('div', { class: 'c-step-text', 'data-kit': '', 'aria-live': 'polite' });
    const foot = h('div', { class: 'c-steps-foot', 'data-kit': '' }, text,
      h('div', { class: 'c-steps-bar', 'data-kit': '' }, dots, count, all, back, next));
    if (captions.length) captions[0].before(foot);
    else root.append(foot);
    text.append(...captions);
    let at = 1;
    let whole = false;
    const show = (n) => {
      at = Math.min(Math.max(1, n), total);
      root.toggleAttribute('data-all', whole);
      for (const t of targets) {
        const s = Number(t.dataset.step) || 0;
        t.toggleAttribute('data-ghost', !whole && s > at);
        t.toggleAttribute('data-current', !whole && s === at);
      }
      captions.forEach((c, i) => c.toggleAttribute('data-on', whole || i === at - 1));
      [...dots.children].forEach((dot, i) => dot.toggleAttribute('data-on', i < at));
      count.textContent = `${at} of ${total}`;
      back.disabled = at === 1;
      next.textContent = at === total ? 'Start over' : 'Next';
      all.textContent = whole ? 'Step through' : 'Show all';
      all.setAttribute('aria-pressed', String(whole));
    };
    back.addEventListener('click', () => show(at - 1));
    next.addEventListener('click', () => show(at === total ? 1 : at + 1));
    all.addEventListener('click', () => { whole = !whole; show(whole ? at : 1); });
    root.addEventListener('keydown', (e) => {
      if (whole || e.target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); show(at + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1); }
    });
    show(1);
  }

  /* ---------- <c-linked> ---------- */
  function upgradeLinked(root) {
    let hot = null;
    const light = (name) => {
      if (name === hot) return;
      hot = name;
      for (const n of root.querySelectorAll('[data-link]')) n.toggleAttribute('data-hot', name != null && n.dataset.link === name);
    };
    const linkOf = (target) => {
      const n = target?.closest?.('[data-link]');
      return n && root.contains(n) ? n.dataset.link : null;
    };
    root.addEventListener('mouseover', (e) => light(linkOf(e.target)));
    root.addEventListener('mouseleave', () => light(null));
    root.addEventListener('focusin', (e) => light(linkOf(e.target)));
    root.addEventListener('focusout', (e) => { if (!root.contains(e.relatedTarget)) light(null); });
    for (const n of root.querySelectorAll('[data-link]')) {
      if (!n.matches('a, button, input, select, textarea, [tabindex]')) n.setAttribute('tabindex', '0');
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
      const state = h('span', { class: 'c-state', 'data-kit': '' });
      const owner = heading.closest('c-decision');
      const matches = (q) => q.visual ? q.heading === heading : owner && q.root === owner;
      const d = decisions.find(matches);
      const settled = settledDecisions.some(matches);
      rows.push({ d, settled, state, row: h('li', {}, link, d || settled ? state : null) });
    }
    const refresh = () => {
      for (const r of rows) {
        const [word, hue] = r.settled ? ['Settled', 'done'] : r.d ? (answerOf(r.d) ? ['Answered', 'running'] : ['Open', 'waiting']) : [null, null];
        if (!word) continue;
        r.state.textContent = word;
        r.state.setAttribute('data-state', hue);
      }
    };
    root.replaceChildren(h('nav', { 'aria-label': 'On this page', 'data-kit': '' }, h('ol', { 'data-kit': '' }, ...rows.map((r) => r.row))));
    contents.push(refresh);
    refresh();
  }

  /* ---------- <c-code> ---------- */
  function rootUrl() {
    const meta = document.querySelector('meta[name="c-root"]')?.getAttribute('content');
    return new URL(meta ? meta.replace(/\/?$/, '/') : './', document.baseURI);
  }

  async function upgradeCode(root) {
    if (root.hasAttribute('data-baked')) return;
    const file = root.getAttribute('file') ?? '';
    const spec = { lines: root.getAttribute('lines'), mark: root.getAttribute('mark'), links: root.getAttribute('links') };
    const range = parseRange(spec.lines);
    root.innerHTML =
      `<div class="c-code-head" data-kit><code>${escapeHtml(file)}</code>${range ? `<span>${range.from}–${range.to}</span>` : ''}</div>` +
      '<div class="c-code-note" data-kit>Loading…</div>';
    if (!file) {
      root.lastChild.textContent = 'No file given';
      root.lastChild.setAttribute('data-error', '');
      return;
    }
    try {
      root.innerHTML = codeMarkup(file, await Kit.loadFile(file), spec);
    } catch (err) {
      root.lastChild.textContent = `Could not read ${file}${err?.message ? ` (${err.message})` : ''}`;
      root.lastChild.setAttribute('data-error', '');
    }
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
    const questions = new Map();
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
        const d = { visual: true, root, heading, key: ask.key, question: words(heading), options };
        if (ask.settled) { settledDecisions.push(d); return; }
        if (questions.has(d.key) || decisions.some((q) => q.key === d.key)) return;
        decisions.push(d);
        questions.set(d.key, d);
        const s = (state.answers[d.key] ??= { chosen: [], other: '', remarks: {} });
        if (s.otherSelected === undefined) {
          s.otherSelected = s.chosen.includes('other');
          s.chosen = s.chosen.filter((key) => key !== 'other');
        }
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
    if (questions.size && V.syncVisualQuestions) visualQuestions.set(figure, V.syncVisualQuestions);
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
        if (o) { n.setAttribute('data-hue', String(o.hue ?? o.node.dataset.hue)); break; }
      }
    }
  }

  /* ---------- Upgrade and start ---------- */
  function upgrade(scope = document) {
    const fresh = (sel) => [...scope.querySelectorAll(sel)].filter((n) => !n.hasAttribute('data-kit-ready'));
    for (const n of fresh('c-code')) { n.setAttribute('data-kit-ready', ''); void upgradeCode(n); }
    for (const n of fresh('c-decision')) { n.setAttribute('data-kit-ready', ''); upgradeDecision(n, decisions.length); }
    for (const n of fresh('c-steps')) { n.setAttribute('data-kit-ready', ''); upgradeSteps(n); }
    for (const n of fresh('c-linked')) { n.setAttribute('data-kit-ready', ''); upgradeLinked(n); }
    for (const n of fresh('c-visual')) { n.setAttribute('data-kit-ready', ''); upgradeVisual(n); }
    for (const n of fresh('pre.mermaid[data-c-mermaid-key]')) upgradeDiagram(n);
    const anchor = (d) => d.heading ?? d.root;
    decisions.sort((a, b) => anchor(a).compareDocumentPosition(anchor(b)) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    for (const n of fresh('c-contents')) { n.setAttribute('data-kit-ready', ''); upgradeContents(n); }
    applyHues(scope);
    highlightPasted(scope);
    if (decisions.length) bar.wanted = true;
    bar.refresh();
  }

  const Kit = {
    version: 1,
    /** Reads a file for <c-code>. The bridge may replace it; the default fetches relative to the page's root. */
    loadFile: async (file) => {
      const res = await fetch(new URL(file, rootUrl()));
      if (!res.ok) throw new Error(String(res.status));
      return res.text();
    },
    codeMarkup,
    highlight,
    highlightCode,
    repoHue,
    parseRange,
    parseSet,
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

  if (typeof document === 'undefined') return; // loaded for its pure helpers (scripts/test-bake.mjs)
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
