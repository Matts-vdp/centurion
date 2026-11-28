/*
 * bridge.js: Centurion's side of a page (docs/pages-research.md 5.3 to 5.5). Never part of a standalone copy.
 * Loads after kit.js. Adds Use and Comment modes (Ctrl+I), notes with numbered markers, and the talk with the host.
 *
 * Messages, over window.postMessage. Every message is { channel: 'centurion-page', type, ...fields }; the page
 * only listens to window.parent and only sends to it. Nothing else crosses: no calls, no page script.
 *
 *   page → host
 *     ready    { title, decisions: [{ key, question }], mode, hasDiagrams }  after the kit upgraded the page
 *     mode     { mode: 'use' | 'comment' }                       the user switched inside the page (Ctrl+I)
 *     notes    { notes: Note[] }                                 the whole list, after every change
 *     answers  { answers: Answer[] }                             the answered decisions, after every change
 *     answers-restored { answers: Answer[] }                     restored answers that still apply to this version
 *     scroll   { y }                                             where the reader is, after scrolling stops
 *     layout   { request, width, height, issues: Issue[] }       the answer to measure
 *     link     { link }                                          a file:, expert: or web link the reader clicked
 *     mermaid  { request, theme, diagrams: [{ key, source }] }   draw each source for the current theme
 *   host → page
 *     theme    { theme: 'light' | 'dark' }                       sets the resolved app theme on <html>
 *     mermaid  { request, key, svg?, error? }                    one finished render (or its error)
 *     mode     { mode: 'use' | 'comment' }                       switches the mode (the panel's Use | Comment)
 *     notes    { notes: Note[] }                                 restores notes after a reload (not echoed back)
 *     answers  { answers: Answer[], submitted? }                 restores answers after a reload
 *     submitted-answers { submitted: { [key]: string } }        folds Asks matching the submitted snapshots
 *     scroll   { y }                                             restores the scroll position after a reload
 *     measure  { request }                                       the layout check: once fonts and the kit are
 *                                                                ready, measure the render and answer with layout
 *
 *   Issue   { kind: 'overflow' | 'clipped' | 'overlap', label, selector, line?, detail }
 *
 *   Note    { n, kind: 'element' | 'text', section, label?, quote?, selector, line?, text }
 *           an element note keeps a short label (its tag and first six words), a text note the selected words;
 *           both keep the section heading and a selector (kit-made wrappers left out); `line` is the source line
 *           when the server marked elements with data-c-line.
 *   Answer  { key, question, choices: [{ key, title }], other: string | null, remarks: { [optionKey]: string } }
 *
 * In a reply (data-c-embed="reply"), centurion-html carries only theme from the host and height and link to it.
 *
 * With no parent window (the page opened on its own), the kit's bar shows the notes count, the mode switch and
 * Copy answers, and notes are kept in localStorage.
 */
(() => {
  'use strict';
  const kit = window.CenturionKit;
  if (!kit || window.CenturionBridge) return;

  const inline = document.documentElement.dataset.cEmbed === 'reply';
  const CHANNEL = inline ? 'centurion-html' : 'centurion-page';
  const hosted = window.parent !== window;
  if (inline) {
    if (!hosted) return;
    kit.bar.setHosted(true);
    connectLinks();
    window.addEventListener('message', (e) => {
      if (e.source !== window.parent) return;
      const m = e.data;
      if (!m || m.channel !== CHANNEL || m.type !== 'theme' || Object.keys(m).length !== 3) return;
      if (m.theme === 'dark' || m.theme === 'light' || m.theme === null) setTheme(m.theme);
    });
    kit.whenReady(() => {
      let last = -1;
      const measure = () => {
        // Scroll heights can include the iframe viewport. The flow-root body measures the content even as it shrinks.
        const height = Math.ceil(document.body.getBoundingClientRect().height);
        if (height === last) return;
        last = height;
        post('height', { height });
      };
      new ResizeObserver(measure).observe(document.body, { box: 'border-box' });
      // Script-driven updates can happen while Chromium is throttling layout observers in an embedded frame.
      new MutationObserver(measure).observe(document.body, { attributes: true, childList: true, characterData: true, subtree: true });
      measure();
    });
    return;
  }
  const STORE = 'c-notes:' + location.pathname;
  const TARGETS = 'h1, h2, h3, h4, h5, h6, p, li, dt, dd, th, td, pre, blockquote, figure, figcaption, img, summary, label, ' +
    'c-option, c-fact, c-step, c-code, [data-link], [data-step], [data-note]';
  const CONTROLS = 'input, textarea, select, button, summary, [contenteditable]';

  let notes = []; // { kind, section, label, quote, selector, line, text, el }
  let mode = 'use';
  let hover = null;
  let pop = null;
  let selectionNote = false; // a mouseup just opened a note on selected words; the click after it is not a new note

  /* ---------- Styles (Centurion-only, so not in page.css) ---------- */
  const style = document.createElement('style');
  style.setAttribute('data-bridge', '');
  style.textContent = `
    html[data-c-mode='comment'] body, html[data-c-mode='comment'] body *:not(input):not(textarea):not(select):not([data-bridge]):not([data-bridge] *) { cursor: crosshair; }
    [data-c-hover] { outline: 1.5px dashed var(--accent-line) !important; outline-offset: 3px; }
    .c-flash { animation: c-flash 900ms ease-out; }
    @keyframes c-flash { from { background-color: var(--accent-soft); } to { background-color: transparent; } }
    .c-markers { position: absolute; inset: 0 auto auto 0; width: 0; height: 0; z-index: 15; }
    .c-num { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: var(--accent); color: var(--on-accent); font: 600 10.5px/1 var(--font); }
    .c-marker { position: absolute; padding: 0; border: 0; cursor: pointer; box-shadow: 0 0 0 2px var(--canvas); translate: -50% -50%; }
    .c-marker:hover { background: color-mix(in srgb, var(--accent) 85%, var(--text)); }
    .c-pop { position: absolute; z-index: 30; box-sizing: border-box; width: min(300px, calc(100vw - 32px)); display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 12px; border-radius: 12px; background: var(--raised); box-shadow: var(--shadow-float); font-size: 14px; }
    .c-pop .c-what { color: var(--text-3); font-size: 12.5px; quotes: '“' '”'; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .c-pop textarea { display: block; width: 100%; min-height: 40px; max-height: 144px; padding: 0; border: 0; border-radius: 0; background: transparent; box-shadow: none; outline: none; resize: none; font-size: 15px; line-height: 1.4; }
    .c-pop-row { display: flex; gap: 8px; align-items: center; min-width: 0; }
    .c-pop-row button { padding: 4px 12px; font-size: 13.5px; white-space: nowrap; }
    .c-pop .c-hint { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--text-3); font: 12.5px var(--font); white-space: nowrap; }
    .c-pop .c-del { padding: 4px 0; background: none; color: var(--failed); }
    .c-seg { display: inline-flex; gap: 2px; padding: 3px; border-radius: 9px; background: var(--fill); }
    .c-seg button { padding: 4px 11px; border-radius: 7px; background: transparent; color: var(--text-2); font-size: 13px; }
    .c-seg button:hover { background: var(--fill-2); color: var(--text); }
    .c-seg button[aria-pressed='true'] { background: var(--raised); color: var(--text); box-shadow: 0 1px 2px rgb(0 0 0 / 0.12); }
    .c-kbd { color: var(--text-3); font: 11.5px var(--mono); }
  `;
  document.head.append(style);

  /* ---------- Talking to the host ---------- */
  function post(type, fields = {}) {
    if (!hosted) return;
    // The parent is the only receiver; the panel's origin isn't known inside a sandboxed frame.
    window.parent.postMessage({ channel: CHANNEL, type, ...fields }, '*');
  }
  function setTheme(theme) {
    if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-theme', theme);
    else document.documentElement.removeAttribute('data-theme');
  }
  const noteData = () => notes.map((n, i) => {
    const out = { n: i + 1, kind: n.kind, section: n.section, selector: n.selector, text: n.text };
    if (n.kind === 'text') out.quote = n.quote;
    else out.label = n.label;
    if (n.line != null) out.line = n.line;
    return out;
  });

  window.addEventListener('message', (e) => {
    if (!hosted || e.source !== window.parent) return;
    const m = e.data;
    if (!m || m.channel !== CHANNEL) return;
    if (m.type === 'theme') {
      setTheme(m.theme);
      const request = kit.mermaid.request(m.theme);
      if (request) post('mermaid', request);
    } else if (m.type === 'mermaid') {
      kit.mermaid.receive(m);
    } else if (m.type === 'mode') {
      setMode(m.mode === 'comment' ? 'comment' : 'use', true);
    } else if (m.type === 'notes' && Array.isArray(m.notes)) {
      notes = m.notes.map((n) => ({ ...n, el: null }));
      changed(false);
    } else if (m.type === 'answers' && Array.isArray(m.answers)) {
      kit.setAnswers(m.answers);
      if (m.submitted) kit.setSubmittedAnswers(m.submitted);
      post('answers-restored', { answers: kit.answers() });
    } else if (m.type === 'submitted-answers') {
      kit.setSubmittedAnswers(m.submitted);
    } else if (m.type === 'scroll' && Number.isFinite(m.y)) {
      kit.whenReady(() => requestAnimationFrame(() => window.scrollTo(0, m.y)));
    } else if (m.type === 'measure' && typeof m.request === 'string') {
      measureSoon(m.request);
    }
  });

  // Where the reader is, so a reload (the agent edited the page) comes back to the same place.
  let scrollTimer = 0;
  window.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => post('scroll', { y: Math.round(window.scrollY) }), 200);
  }, { passive: true });

  /* ---------- The layout check: what the real render shows (docs/pages-research.md 5.1) ---------- */
  function measureSoon(request) {
    kit.whenReady(() => {
      const fonts = document.fonts?.ready ?? Promise.resolve();
      // After two frames, so the layout has settled; a timer too, since a hidden tab draws no frames.
      // A frame that has no size yet (opened while the window was hidden) waits a little for one.
      let done = false;
      let tries = 0;
      const run = () => {
        if (done) return;
        if (document.documentElement.clientWidth === 0 && tries++ < 8) { setTimeout(run, 400); return; }
        done = true;
        kit.mermaid.whenDrawn(() => {
          let issues;
          try { issues = measure(); } catch (err) { issues = []; }
          post('layout', { request, width: document.documentElement.clientWidth, height: document.documentElement.scrollHeight, issues });
        });
      };
      fonts.then(() => {
        requestAnimationFrame(() => requestAnimationFrame(run));
        setTimeout(run, 500);
      });
    });
  }

  const visible = (el) => {
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05;
  };
  const own = (el) => !el.closest('[data-bridge], .c-bar, script, style, template, head');
  const where = (el) => {
    const line = el.closest('[data-c-line]')?.getAttribute('data-c-line');
    return { label: labelOf(el), selector: selectorOf(el), ...(line ? { line: Number(line) } : {}) };
  };

  function measure() {
    const vw = document.documentElement.clientWidth;
    const issues = [];
    const seen = new Set();
    const els = [...document.body.querySelectorAll('*')].filter((el) => own(el) && visible(el)).slice(0, 4000);

    // Overflow: wider than the page, unless a scrolling box around it holds it.
    const scrolls = (el) => { const o = getComputedStyle(el).overflowX; return o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip'; };
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.right <= vw + 1 || r.width === 0) continue;
      let held = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (scrolls(p) && p.getBoundingClientRect().right <= vw + 1) { held = true; break; }
        if (seen.has(p)) { held = true; break; }
      }
      if (held) continue;
      seen.add(el);
      issues.push({ kind: 'overflow', ...where(el), detail: `${Math.round(r.right - vw)} px past the right edge at ${vw} px` });
      if (issues.length >= 8) break;
    }

    // Clipped text: a box that hides part of its own text.
    for (const el of els) {
      if (seen.has(el) || el.closest('details:not([open])')) continue;
      const cs = getComputedStyle(el);
      const hidesX = cs.overflowX === 'hidden' || cs.overflowX === 'clip' || cs.textOverflow === 'ellipsis';
      const hidesY = cs.overflowY === 'hidden' || cs.overflowY === 'clip' || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none');
      if (!hidesX && !hidesY) continue;
      if (el.clientWidth <= 2 || el.clientHeight <= 2 || !(el.innerText || '').trim()) continue;
      const x = hidesX && el.scrollWidth > el.clientWidth + 1;
      const y = hidesY && el.scrollHeight > el.clientHeight + 1;
      if (!x && !y) continue;
      seen.add(el);
      issues.push({ kind: 'clipped', ...where(el), detail: x ? `text cut off on the right (${el.scrollWidth - el.clientWidth} px)` : `text cut off at the bottom (${el.scrollHeight - el.clientHeight} px)` });
      if (issues.length >= 16) break;
    }

    // Overlaps: lines of text from different blocks drawn over each other (SVG text included).
    const boxes = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walker.nextNode(); n && boxes.length < 3000; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      const el = n.parentElement;
      if (!el || !own(el) || !visible(el)) continue;
      range.selectNodeContents(n);
      const block = el.closest('text, p, li, h1, h2, h3, h4, h5, h6, td, th, dt, dd, label, button, figcaption, summary, c-fact, c-step, pre, div, span') ?? el;
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) boxes.push({ r, el, block });
    }
    boxes.sort((a, b) => a.r.top - b.r.top);
    const flagged = new Set();
    outer: for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i];
      for (let j = i + 1; j < boxes.length && boxes[j].r.top < a.r.bottom; j++) {
        const b = boxes[j];
        if (a.block === b.block || a.block.contains(b.block) || b.block.contains(a.block)) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w <= 3 || h <= 3) continue;
        if (flagged.has(a.block) || flagged.has(b.block)) continue;
        flagged.add(a.block); flagged.add(b.block);
        const other = where(b.block);
        issues.push({ kind: 'overlap', ...where(a.block), detail: `drawn over ${other.label}${other.line ? ` (line ${other.line})` : ''}` });
        if (issues.length >= 24) break outer;
      }
    }
    return issues;
  }

  function changed(send = true) {
    if (!hosted) {
      try { localStorage.setItem(STORE, JSON.stringify(noteData())); } catch { /* not kept */ }
    }
    if (send) post('notes', { notes: noteData() });
    placeMarkers();
    kit.bar.refresh();
  }

  /* ---------- Where a note points ---------- */
  function targetOf(node) {
    let el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el || el.closest('[data-bridge]') || !document.body.contains(el)) return null;
    const svg = el.closest('svg');
    if (svg) {
      const part = el.closest('[data-link], [data-step], [data-note]');
      return part && svg.contains(part) ? part : svg;
    }
    const line = el.closest('.c-code-body > div');
    if (line) return line;
    const hit = el.closest(TARGETS);
    if (hit) return hit;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (getComputedStyle(n).display !== 'inline') return n;
    }
    return null;
  }

  function sectionOf(el) {
    const own = el.matches('h1, h2, h3') ? el : null;
    if (own) return clip(own.textContent, 80);
    let found = null;
    for (const hd of document.querySelectorAll('h1, h2, h3')) {
      if (hd.closest('[data-bridge]')) continue;
      if (hd.compareDocumentPosition(el) & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINED_BY)) found = hd;
      else break;
    }
    return found ? clip(found.textContent, 80) : 'Top of the page';
  }

  function clip(text, max) {
    const t = (text ?? '').replace(/\s+/g, ' ').trim();
    return t.length > max ? t.slice(0, max - 1) + '…' : t;
  }

  function labelOf(el) {
    const code = el.closest('c-code');
    if (code && el.matches('.c-code-body > div')) {
      return `${code.getAttribute('file')}:${el.dataset.line} “${firstWords(el.querySelector('span')?.textContent)}”`;
    }
    const text = el.localName === 'c-option' ? el.getAttribute('title') || 'Other' : el.innerText || el.textContent;
    const w = firstWords(text || el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('title') || '');
    return w ? `<${el.localName}> “${w}”` : `<${el.localName}>`;
  }

  function firstWords(text) {
    const w = (text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    return w.slice(0, 6).join(' ') + (w.length > 6 ? '…' : '');
  }

  // A selector that matches the page as written: kit-made wrappers (data-kit) are left out, siblings are counted
  // without them, and keyed components use their key.
  const isKit = (n) => n.hasAttribute('data-kit') && !(n.localName === 'c-option' && n.hasAttribute('data-other'));
  function nthOf(n) {
    let i = 0;
    for (const s of n.parentElement.children) {
      if (s.localName === n.localName && !s.hasAttribute('data-kit')) i++;
      if (s === n) return i;
    }
    return i;
  }
  function selectorOf(el) {
    const parts = [];
    let joiner = ' > ';
    for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (isKit(n) && n !== el) { joiner = ' '; continue; }
      let seg;
      let stop = false;
      if (/^[A-Za-z][\w-]*$/.test(n.id) && !n.id.startsWith('c-')) { seg = '#' + n.id; stop = true; }
      else if (n.localName === 'c-decision' && n.getAttribute('key')) { seg = `c-decision[key=${JSON.stringify(n.getAttribute('key'))}]`; stop = true; }
      else if (n.localName === 'c-option' && n.getAttribute('key')) seg = `c-option[key=${JSON.stringify(n.getAttribute('key'))}]`;
      else if (n.localName === 'c-fact' && n.hasAttribute('name')) seg = `c-fact[name=${JSON.stringify(n.getAttribute('name'))}]`;
      else if (n.matches('.c-code-body > div')) seg = `[data-line="${n.dataset.line}"]`;
      else seg = `${n.localName}:nth-of-type(${nthOf(n)})`;
      parts.unshift(parts.length ? seg + joiner : seg);
      joiner = ' > ';
      if (stop) break;
    }
    return parts.join('');
  }

  // Finds the element a selector from selectorOf names, counting siblings the same way.
  function resolve(selector) {
    if (!selector) return null;
    const tokens = selector.match(/\s>\s|\s|(?:[^\s>[]|\[[^\]]*\])+/g) ?? [];
    let current = [document.body];
    let joiner = ' > ';
    for (const tok of tokens) {
      if (tok === ' > ' || tok === ' ') { joiner = tok; continue; }
      let m;
      if (tok.startsWith('#')) {
        const found = document.getElementById(tok.slice(1));
        current = found ? [found] : [];
      } else if ((m = /^([\w-]*)\[([\w-]+)(?:=(".*"))?\]$/.exec(tok))) {
        const [, tag, attr, raw] = m;
        const value = raw ? JSON.parse(raw) : null;
        const ok = (n) => (!tag || n.localName === tag) && (value == null ? n.hasAttribute(attr) : n.getAttribute(attr) === value);
        current = pick(current, joiner, ok, tag === 'c-decision');
      } else if ((m = /^([\w-]+):nth-of-type\((\d+)\)$/.exec(tok))) {
        const [, tag, nth] = m;
        current = pick(current, joiner, (n) => n.localName === tag && !n.hasAttribute('data-kit') && nthOf(n) === Number(nth));
      } else return null;
      if (!current.length) return null;
      joiner = ' > ';
    }
    return current[0] ?? null;
  }
  function pick(from, joiner, ok, anywhere = false) {
    const out = [];
    for (const c of anywhere ? [document.body] : from) {
      if (joiner === ' > ' && !anywhere) {
        // A direct child, looking through kit-made wrappers.
        const walk = (p) => { for (const n of p.children) { if (isKit(n)) walk(n); else if (ok(n)) out.push(n); } };
        walk(c);
      } else {
        for (const n of c.querySelectorAll('*')) if (ok(n)) out.push(n);
      }
    }
    return out;
  }

  const elementOf = (note) => {
    if (note.el && document.body.contains(note.el)) return note.el;
    note.el = resolve(note.selector);
    return note.el;
  };

  /* ---------- Markers ---------- */
  const layer = document.createElement('div');
  layer.className = 'c-markers';
  layer.setAttribute('data-bridge', '');
  function placeMarkers() {
    if (!layer.isConnected) document.body.append(layer);
    layer.replaceChildren();
    const perEl = new Map();
    notes.forEach((note, i) => {
      const el = elementOf(note);
      if (!el || !el.getClientRects().length) return;
      const r = el.getBoundingClientRect();
      const k = perEl.get(el) ?? 0;
      perEl.set(el, k + 1);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'c-num c-marker';
      b.textContent = String(i + 1);
      b.title = 'Edit note';
      b.setAttribute('aria-label', `Note ${i + 1}: ${note.text}`);
      b.style.left = `${Math.min(r.right, document.documentElement.clientWidth - 12) - k * 22 + window.scrollX}px`;
      b.style.top = `${r.top + window.scrollY}px`;
      b.addEventListener('click', (e) => { e.stopPropagation(); openPop(b.getBoundingClientRect(), el, i); });
      layer.append(b);
    });
  }
  let queued = false;
  const later = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; placeMarkers(); });
  };
  window.addEventListener('resize', later);
  document.addEventListener('toggle', later, true);
  document.addEventListener('click', later);
  kit.whenReady(() => { if (typeof ResizeObserver !== 'undefined') new ResizeObserver(later).observe(document.body); });
  document.fonts?.ready.then(later);

  /* ---------- The note field ---------- */
  function closePop() {
    pop?.remove();
    pop = null;
    setHover(null);
  }
  function openPop(rect, el, editIndex = -1, draft = null) {
    closePop();
    setHover(null);
    const editing = editIndex >= 0;
    const note = editing ? notes[editIndex] : draft;
    // The element being annotated stays outlined, so the card needs no label for it; a text note quotes the words.
    if (note.kind !== 'text') setHover(el);
    pop = document.createElement('div');
    pop.className = 'c-pop';
    pop.setAttribute('data-bridge', '');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', editing ? `Note ${editIndex + 1}` : 'New note');
    const q = note.kind === 'text' ? document.createElement('q') : null;
    if (q) {
      q.className = 'c-what';
      q.textContent = note.quote;
    }
    const ta = document.createElement('textarea');
    ta.rows = 1;
    ta.placeholder = 'Add a note';
    ta.setAttribute('aria-label', 'Note');
    ta.value = editing ? note.text : '';
    const fit = () => {
      ta.style.height = 'auto';
      ta.style.height = `${ta.scrollHeight}px`;
    };
    ta.addEventListener('input', fit);
    const row = document.createElement('div');
    row.className = 'c-pop-row';
    const hint = Object.assign(document.createElement('span'), { className: 'c-hint', textContent: `Enter ${editing ? 'saves' : 'adds'} · Esc cancels` });
    const del = Object.assign(document.createElement('button'), { type: 'button', className: 'c-del', textContent: 'Delete' });
    const save = Object.assign(document.createElement('button'), { type: 'button', className: 'primary', textContent: editing ? 'Save' : 'Add' });
    row.append(hint, ...(editing ? [del] : []), save);
    pop.append(...(q ? [q] : []), ta, row);
    document.body.append(pop);
    fit();
    const width = pop.offsetWidth;
    pop.style.top = `${rect.bottom + window.scrollY + 8}px`;
    pop.style.left = `${Math.min(Math.max(16, rect.left), document.documentElement.clientWidth - width - 16) + window.scrollX}px`;
    ta.focus();
    const commit = () => {
      const text = ta.value.trim();
      if (editing) {
        if (text) notes[editIndex].text = text;
        else notes.splice(editIndex, 1);
      } else if (text) {
        notes.push({ ...draft, text, el });
      }
      closePop();
      changed();
    };
    save.addEventListener('click', commit);
    del.addEventListener('click', () => { notes.splice(editIndex, 1); closePop(); changed(); });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(); }
    });
  }

  function draftFor(el, kind, quote) {
    const line = el.closest('[data-c-line]')?.getAttribute('data-c-line');
    return {
      kind,
      section: sectionOf(el),
      selector: selectorOf(el),
      ...(kind === 'text' ? { quote } : { label: labelOf(el) }),
      ...(line ? { line: Number(line) } : {}),
    };
  }

  /* ---------- Modes ---------- */
  function setHover(el) {
    hover?.removeAttribute('data-c-hover');
    hover = el;
    hover?.setAttribute('data-c-hover', '');
  }
  function setMode(next, fromHost = false) {
    if (next === mode) return;
    mode = next;
    document.documentElement.setAttribute('data-c-mode', mode);
    if (mode === 'use') { setHover(null); closePop(); }
    for (const b of seg?.querySelectorAll('button') ?? []) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    if (!fromHost) post('mode', { mode });
  }
  document.documentElement.setAttribute('data-c-mode', mode);

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      setMode(mode === 'comment' ? 'use' : 'comment');
    } else if (e.key === 'Escape' && pop) {
      closePop();
    }
  });
  document.addEventListener('mouseover', (e) => {
    if (mode === 'comment' && !pop) setHover(e.target.closest?.(CONTROLS) ? null : targetOf(e.target));
  });
  document.addEventListener('mouseleave', () => setHover(null));

  // A click on an element opens a note; native controls stay usable, and the bridge's own UI works as usual.
  document.addEventListener('click', (e) => {
    if (mode !== 'comment' || e.target.closest('[data-bridge]')) return;
    if (e.target.closest(CONTROLS)) return;
    e.preventDefault();
    e.stopPropagation();
    if (selectionNote) { selectionNote = false; return; } // the selection's note opened on mouseup
    const el = targetOf(e.target);
    if (!el) return;
    // A tall element would put the card far from the click: open it at the click instead.
    const box = el.getBoundingClientRect();
    const at = box.height > 160 ? { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY } : box;
    openPop(at, el, -1, draftFor(el, 'element'));
  }, true);
  // Links the app follows (file:path[:line], expert:name, web links) go to the host: the sandboxed panel can't open
  // them itself. In comment mode the click above makes a note instead. On its own, a page opens web links itself.
  connectLinks();
  function connectLinks() {
    if (!hosted) return;
    const supported = /^(file:|expert:|https?:\/\/)/i;
    document.addEventListener('click', (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a || a.closest('[data-bridge]') || (inline && e.defaultPrevented)) return;
      const href = a.getAttribute('href').trim();
      if (inline || supported.test(href)) e.preventDefault();
      if (inline && !e.isTrusted) return;
      if (supported.test(href)) post('link', { link: href });
      else if (inline && href.startsWith('#')) document.getElementById(href.slice(1))?.scrollIntoView();
    });
    // The kit emits a c-visual event when its renderer follows a link.
    document.addEventListener('c-visual', (e) => {
      const event = e.detail;
      if (event?.type !== 'link' || typeof event.link !== 'string' || !supported.test(event.link)) return;
      e.preventDefault();
      post('link', { link: event.link });
    });
  }
  document.addEventListener('mouseup', (e) => {
    if (mode !== 'comment' || e.target.closest('[data-bridge]') || e.target.closest(CONTROLS)) return;
    const sel = window.getSelection();
    const text = sel?.toString().replace(/\s+/g, ' ').trim();
    if (!text || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const el = targetOf(range.commonAncestorContainer) ?? document.querySelector('main') ?? document.body;
    selectionNote = true;
    openPop(range.getBoundingClientRect(), el, -1, draftFor(el, 'text', clip(text, 160)));
  });

  /* ---------- Standalone: the bar's notes count, mode switch and the notes in Copy answers ---------- */
  let seg = null;
  if (!hosted) {
    try { notes = (JSON.parse(localStorage.getItem(STORE)) ?? []).map((n) => ({ ...n, el: null })); } catch { notes = []; }
    seg = document.createElement('span');
    seg.className = 'c-seg';
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Mode');
    for (const [m, label] of [['use', 'Use'], ['comment', 'Comment']]) {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
      b.dataset.mode = m;
      b.setAttribute('aria-pressed', String(m === mode));
      b.addEventListener('click', () => setMode(m));
      seg.append(b);
    }
    const kbd = Object.assign(document.createElement('span'), { className: 'c-kbd', textContent: 'Ctrl+I' });
    kit.bar.counts.push(() => `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`);
    kit.addExport(() => {
      if (!notes.length) return '';
      const lines = ['Notes'];
      for (const n of noteData()) {
        const on = n.kind === 'text' ? `on “${n.quote}”` : `on ${n.label}`;
        lines.push(`- [${n.section}] ${on}: ${n.text}`);
      }
      return lines.join('\n');
    });
    kit.whenReady(() => {
      kit.bar.add(seg);
      kit.bar.add(kbd);
      kit.bar.need();
    });
  } else {
    kit.bar.setHosted(true);
  }

  kit.whenReady(() => {
    kit.onChange((answers) => post('answers', { answers }));
    post('ready', { title: document.title || clip(document.querySelector('h1')?.textContent, 80), decisions: kit.decisions(), mode, hasDiagrams: kit.mermaid.any() });
    placeMarkers();
  });

  window.CenturionBridge = { version: 1, mode: () => mode, notes: noteData, setMode };
})();
