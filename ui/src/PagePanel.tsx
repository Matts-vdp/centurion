import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { AgentRecord, LiveMessage } from './api';
import { editedPath, fileLinks, joinPath } from './fileStore';
import { splitFileLink } from '../../src/visual';
import { ChatIcon, CloseIcon, MoreIcon } from './icons';
import {
  layoutRequests,
  pageApi,
  pageDiagramRenders,
  pageInputs,
  pagePanels,
  pageScroll,
  pageUrl,
  reportAnswers,
  requestKey,
  samePage,
  saveCopy,
  type PageInfo,
  type PagePanelState,
  type LayoutIssue,
  type PageQuestion,
} from './pageStore';
import { store } from './store';

/** The bridge's `decisions` list, keeping only well-formed entries. */
function readQuestions(value: unknown): PageQuestion[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((d): d is PageQuestion => !!d && typeof d.key === 'string' && d.key !== '')
    .map((d) => ({ key: d.key, question: typeof d.question === 'string' ? d.question : '' }));
}

/**
 * The Page panel (docs/pages-research.md 5.2): a page an agent showed, in a sandboxed srcdoc frame.
 * It takes the right slot instead of Files. Notes and answers come from the page's bridge (kit/bridge.js) over
 * postMessage and go to the composer's chips; a reload (the agent edited the page) restores them, and the scroll.
 */

const CHANNEL = 'centurion-page';
const COMPACT_BELOW = 620;
const MIN_WIDTH = 320;
const MIN_REST = 320;
/** The layout check also renders the page this wide (NARROW_PAGE_WIDTH in src/pages.ts) when the panel is wider. */
const NARROW = 520;
/** How long the panel waits for both renders before sending what it has (show_page waits 8 s in all). */
const MEASURE_MS = 6000;

type Measure = { width: number; height: number; issues: LayoutIssue[] };
const readMeasure = (m: Record<string, unknown>): Measure => ({
  width: Number(m.width) || 0,
  height: Number(m.height) || 0,
  issues: Array.isArray(m.issues) ? (m.issues as LayoutIssue[]) : [],
});

type Props = { agent: AgentRecord; pane: number; state: PagePanelState; onSelect: (id: string) => void };
type Mode = 'use' | 'comment';
type PageDocument = { html: string; info: PageInfo; version: number | null; reload: number; diagrams: ReturnType<typeof pageDiagramRenders> };
const darkScheme = '(prefers-color-scheme: dark)';

function themeMessage() {
  const theme = document.documentElement.getAttribute('data-theme');
  const dark = theme === 'dark' || (theme !== 'light' && matchMedia(darkScheme).matches);
  return { type: 'theme', theme: dark ? 'dark' : 'light' };
}

export function PagePanel({ agent, pane, state, onSelect }: Props) {
  const path = state.path!;
  const live = state.version === null;
  const ref = useRef<HTMLElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [compact, setCompact] = useState(false);
  const [loaded, setLoaded] = useState<PageDocument | null>(null);
  const [savable, setSavable] = useState<PageDocument | null>(null);
  const doc = loaded?.version === state.version ? loaded : null;
  const info = doc?.info ?? null;
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [reload, setReload] = useState(0);
  const [mode, setMode] = useState<Mode>('use');
  const [title, setTitle] = useState<string | null>(state.title);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const scrollKey = `${requestKey(agent.id, path)}\n${state.version ?? ''}`;

  const now = useRef({ doc, title, live, mode, scrollKey });
  now.current = { doc, title, live, mode, scrollKey };

  useLayoutEffect(() => {
    const host = ref.current?.parentElement;
    if (!host) return;
    const observer = new ResizeObserver(() => setCompact(host.clientWidth < COMPACT_BELOW));
    observer.observe(host);
    setCompact(host.clientWidth < COMPACT_BELOW);
    return () => observer.disconnect();
  }, []);

  useEffect(() => setTitle(state.title), [path, state.title]);

  // The ⋯ menu closes on Escape, a click outside it, or a click into the page (the frame takes focus: the window blurs).
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key !== 'Escape' : e.type !== 'blur' && menuRef.current?.contains(e.target as Node)) return;
      e.stopPropagation();
      setMenu(false);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', close, true);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', close, true);
      window.removeEventListener('blur', close);
    };
  }, [menu]);
  useEffect(() => setSaveError(''), [agent.id, path, state.version]);

  // Where the page is served (the key stays the same per file; `reload` reloads the frame).
  useEffect(() => {
    let cancelled = false;
    setError('');
    Promise.all([pageApi.info(agent.id, path, state.version), pageApi.document(agent.id, path, state.version)]).then(
      ([i, d]) => {
        if (cancelled) return;
        setLoaded({
          html: d.html, info: i, version: state.version, reload,
          diagrams: pageDiagramRenders(agent.id, path, d.diagramKeys),
        });
      },
      (err) => !cancelled && setError(err instanceof Error ? err.message : String(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [agent.id, path, state.version, reload]);

  /** A link the reader clicked in the page: a file opens in the Files panel (its Back returns here), an expert is selected, a web link opens in a tab. */
  const followLink = (link: string, title: string | null) => {
    if (/^https?:\/\//i.test(link)) {
      window.open(link, '_blank', 'noopener,noreferrer');
    } else if (link.startsWith('expert:')) {
      const wanted = link.slice(7).trim().toLowerCase();
      const rootId = agent.parentId ?? agent.id;
      for (const a of store.getState().agents.values()) {
        if ((a.id === rootId || a.parentId === rootId) && (a.id.toLowerCase() === wanted || a.name.toLowerCase() === wanted)) return onSelect(a.id);
      }
    } else if (link.startsWith('file:')) {
      const { path: p, line } = splitFileLink(link);
      if (!p) return;
      const full = /^([a-zA-Z]:[\\/]|[\\/])/.test(p) ? p : joinPath(agent.cwd, p);
      fileLinks.open({ agentId: agent.id, path: full, mode: 'file', line, fromPage: { path, title } });
    }
  };

  // The page's decisions, from its ready message: the answers block names the unanswered ones.
  const questions = useRef<PageQuestion[]>([]);

  const post = (m: Record<string, unknown>) => frame.current?.contentWindow?.postMessage({ channel: CHANNEL, ...m }, '*');

  // The layout check: the panel's own render, and a hidden one at NARROW when the panel is wider (or has no size).
  // Both reports go to the server together.
  const probe = useRef<HTMLIFrameElement>(null);
  const [probeRequest, setProbeRequest] = useState<string | null>(null);
  const measuring = useRef<{ request: string; main?: Measure; narrow?: Measure | null; timer: number } | null>(null);
  const sendLayout = () => {
    const m = measuring.current;
    if (!m) return;
    measuring.current = null;
    window.clearTimeout(m.timer);
    setProbeRequest(null);
    if (!m.main && !m.narrow) return;
    void pageApi
      .layout(agent.id, { request: m.request, ...(m.main ?? { width: 0, height: 0, issues: [] }), ...(m.narrow ? { narrow: m.narrow } : {}) })
      .catch(() => {});
  };
  const startMeasure = (request: string) => {
    if (measuring.current) window.clearTimeout(measuring.current.timer);
    const width = frame.current?.clientWidth ?? 0;
    const narrow = width === 0 || width > NARROW + 40;
    measuring.current = { request, narrow: narrow ? undefined : null, timer: window.setTimeout(sendLayout, MEASURE_MS) };
    setProbeRequest(narrow ? request : null);
    post({ type: 'measure', request });
  };
  const measured = (part: 'main' | 'narrow', m: Record<string, unknown>) => {
    const pending = measuring.current;
    if (!pending || m.request !== pending.request) return;
    pending[part] = readMeasure(m);
    if (pending.main && pending.narrow !== undefined) sendLayout();
  };
  useEffect(() => () => window.clearTimeout(measuring.current?.timer), []);
  // The page's bridge talks only through these messages; anything else from the frame is ignored.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const m = e.data as { channel?: string; type?: string; [k: string]: unknown };
      if (!m || m.channel !== CHANNEL) return;
      const narrow = probe.current?.contentWindow;
      const main = frame.current?.contentWindow;
      const isMain = !!main && e.source === main;
      const target = isMain ? main : narrow;
      const active = now.current.doc;
      if (!target || e.source !== target || !active) return;
      if (m.type === 'mermaid') {
        const { request, theme, diagrams } = m;
        if (typeof request !== 'string' || request.length > 64 || (theme !== 'light' && theme !== 'dark') || !Array.isArray(diagrams)) return;
        active.diagrams.draw(theme, diagrams, isMain, (key, result) => target.postMessage({ channel: CHANNEL, type: 'mermaid', request, key, ...result }, '*'));
        if (isMain) setSavable(active);
        return;
      }
      // The hidden narrow render only draws diagrams and answers the layout check.
      if (!isMain) {
        const request = measuring.current?.request;
        if (m.type === 'ready' && request) {
          target.postMessage({ channel: CHANNEL, ...themeMessage() }, '*');
          target.postMessage({ channel: CHANNEL, type: 'measure', request }, '*');
        }
        if (m.type === 'layout') measured('narrow', m);
        return;
      }
      const { live: isLive, title: t } = now.current;
      const version = active.info.current ?? active.info.versions.at(-1)?.n ?? null;
      switch (m.type) {
        case 'ready': {
          questions.current = readQuestions(m.decisions);
          const shown = t || (typeof m.title === 'string' && m.title ? m.title : null);
          setTitle(shown);
          post(themeMessage());
          if (!m.hasDiagrams) setSavable(active);
          if (isLive) {
            const input = pageInputs.find(agent.id, path);
            if (input?.notes.length) post({ type: 'notes', notes: input.notes });
            if (input?.answers.length) {
              post({ type: 'answers', answers: input.answers, submitted: input.submitted });
            }
            if (shown && input && input.title !== shown) pageInputs.update(agent.id, path, { title: shown });
            if (input && JSON.stringify(input.questions ?? []) !== JSON.stringify(questions.current)) pageInputs.update(agent.id, path, { questions: questions.current });
          }
          const y = pageScroll.get(now.current.scrollKey);
          if (y) post({ type: 'scroll', y });
          if (now.current.mode !== 'use') post({ type: 'mode', mode: now.current.mode });
          const request = layoutRequests.get(requestKey(agent.id, path));
          if (request && isLive) {
            layoutRequests.delete(requestKey(agent.id, path));
            startMeasure(request);
          }
          break;
        }
        case 'notes':
          if (isLive && Array.isArray(m.notes)) pageInputs.update(agent.id, path, { notes: m.notes as never, title: t, version, questions: questions.current });
          break;
        case 'answers':
        case 'answers-restored':
          if (isLive && Array.isArray(m.answers)) {
            pageInputs.update(agent.id, path, { answers: m.answers as never, title: t, version, questions: questions.current });
            reportAnswers(agent.id, path, m.answers as never);
          }
          break;
        case 'link':
          if (typeof m.link === 'string') followLink(m.link, t);
          break;
        case 'scroll':
          if (typeof m.y === 'number') pageScroll.set(now.current.scrollKey, m.y);
          break;
        case 'mode':
          setMode(m.mode === 'comment' ? 'comment' : 'use');
          break;
        case 'layout':
          measured('main', m);
          break;
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [agent.id, path]);

  // The app's theme follows into the page.
  useEffect(() => {
    const update = () => {
      const m = themeMessage();
      post(m);
      probe.current?.contentWindow?.postMessage({ channel: CHANNEL, ...m }, '*');
    };
    const observer = new MutationObserver(update);
    const scheme = matchMedia(darkScheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    scheme.addEventListener('change', update);
    return () => {
      observer.disconnect();
      scheme.removeEventListener('change', update);
    };
  }, []);

  useEffect(() => pageInputs.onClear((a, p, { notes, submitted }) => {
    if (a !== agent.id || !samePage(p, path) || !now.current.live) return;
    post({ type: 'notes', notes });
    if (submitted) post({ type: 'submitted-answers', submitted });
  }), [agent.id, path]);

  // The agent showed it again, or edited it with Edit or Write: reload, keeping scroll, notes and answers.
  useEffect(() => store.onPage((e) => e.agentId === agent.id && samePage(e.path, path) && setReload((r) => r + 1)), [agent.id, path]);
  useEffect(() => {
    let pending = false;
    return store.onLive((e) => {
      if (e.agentId !== agent.id || e.kind !== 'message' || !now.current.live) return;
      const m = e.message as LiveMessage;
      const content = (m.message as { content?: unknown } | undefined)?.content;
      if (m.type === 'assistant' && Array.isArray(content)) {
        for (const block of content as { type?: string; name?: unknown; input?: unknown }[]) {
          if (block.type !== 'tool_use' || typeof block.name !== 'string') continue;
          const p = editedPath(block.name, (block.input ?? {}) as Record<string, unknown>);
          if (p && samePage(p, path)) pending = true;
        }
      } else if (m.type === 'user' && pending) {
        pending = false;
        setReload((r) => r + 1);
      }
    });
  }, [agent.id, path]);

  const switchMode = (next: Mode) => {
    setMode(next);
    post({ type: 'mode', mode: next });
  };

  /** The version shown, as a file of its own; the current one with the answers the page shows. */
  const canSave = !!doc && savable === doc && doc.reload === reload && !error;
  const save = () => {
    if (!doc || !canSave) return;
    setSaveError('');
    const answers = live ? (pageInputs.find(agent.id, path)?.answers ?? []) : null;
    const file = info?.name ?? path.replace(/\\/g, '/').split('/').pop()!;
    saveCopy(agent.id, path, state.version, answers, doc.diagrams, file).catch((err) => setSaveError(err instanceof Error ? err.message : String(err)));
  };

  // The panel loads the document as srcdoc: the desktop app's browser blocks frames from another port. The pages
  // origin (a capability URL) is what "Open in a browser tab" uses.
  const tabUrl = info?.port ? pageUrl(info) : null;
  const versions = info?.versions ?? [];
  const current = info?.current ?? null;
  const older = versions.filter((v) => v.n !== current).reverse();
  const name = title || info?.name || path.replace(/\\/g, '/').split('/').pop();
  const width = state.width !== null ? `${state.width}px` : '55%';

  return (
    <aside ref={ref} className={`page-panel${compact ? ' compact' : ''}`} style={compact ? undefined : { width }} aria-label={`Page: ${name}`}>
      {!compact && <PageDivider pane={pane} />}
      <div className="page-top">
        <span className="page-title" title={path}>{name}</span>
        {versions.length > 0 && (
          <select
            className="page-version"
            aria-label="Version"
            title="Earlier versions of this page"
            value={state.version ?? ''}
            onChange={(e) => pagePanels.set(pane, { version: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">{current ? `v${current}` : 'Edited'}</option>
            {older.map((v) => (
              <option key={v.n} value={v.n}>
                v{v.n} · {new Date(v.mtime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </option>
            ))}
          </select>
        )}
        <button
          className={`page-comment${mode === 'comment' ? ' on' : ''}`}
          aria-pressed={mode === 'comment'}
          disabled={!live}
          title={live ? 'Comment: click an element or select text to leave a note (Ctrl+I in the page switches, Esc stops)' : 'Notes go on the current version'}
          onClick={() => switchMode(mode === 'comment' ? 'use' : 'comment')}
        >
          <ChatIcon size={14} aria-hidden="true" />
          Comment
        </button>
        <div className="menu-anchor" ref={menuRef}>
          <button className="icon-button" title="More actions" aria-label="More page actions" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <MoreIcon size={15} />
          </button>
          {menu && (
            <div className="menu" role="menu">
              <button role="menuitem" onClick={() => { setMenu(false); setReload((r) => r + 1); }}>Reload</button>
              {tabUrl && (
                <button role="menuitem" onClick={() => { setMenu(false); window.open(tabUrl, '_blank', 'noopener,noreferrer'); }}>Open in a browser tab</button>
              )}
              <button role="menuitem" disabled={!canSave} onClick={() => { setMenu(false); save(); }}>
                Save as HTML
                <span className="menu-hint">A standalone copy that opens without Centurion</span>
              </button>
            </div>
          )}
        </div>
        <button className="icon-button page-close" title="Close the page" aria-label="Close the page" onClick={() => pagePanels.close(pane)}>
          <CloseIcon size={15} />
        </button>
      </div>
      {!live && <p className="page-note">Version {state.version}: an earlier version, to read. Notes and answers go on the current one.</p>}
      {saveError && <p className="page-note error" role="alert">Not saved: {saveError}</p>}
      {error ? (
        <p className="page-note error">{error}</p>
      ) : doc !== null ? (
        <iframe key={`${state.version ?? ''}\n${doc.reload}`} ref={frame} className="page-frame" srcDoc={doc.html} title={name} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" />
      ) : (
        <p className="page-note">Loading…</p>
      )}
      {probeRequest && doc !== null && (
        <iframe key={probeRequest} ref={probe} className="page-probe" style={{ width: NARROW }} srcDoc={doc.html} title="Layout check" aria-hidden="true" tabIndex={-1} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" />
      )}
    </aside>
  );
}

function PageDivider({ pane }: { pane: number }) {
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const panel = e.currentTarget.parentElement!;
    const host = panel.parentElement!;
    const rect = host.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const w = Math.round(Math.min(rect.width - MIN_REST, Math.max(MIN_WIDTH, rect.right - ev.clientX)));
      pagePanels.set(pane, { width: w });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('resizing');
    };
    document.body.classList.add('resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div
      className="files-divider"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the page panel"
      tabIndex={0}
      onPointerDown={onPointerDown}
      onDoubleClick={() => pagePanels.set(pane, { width: null })}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const panel = e.currentTarget.parentElement!;
        const w = Math.max(MIN_WIDTH, panel.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? 24 : -24));
        pagePanels.set(pane, { width: w });
      }}
    />
  );
}
