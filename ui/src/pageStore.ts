import { useSyncExternalStore } from 'react';
import { formatAnswer, type PageAnswer } from '../../src/answers';
import { api, apiFile } from './api';
import { renderMermaid, type DiagramTheme } from './Mermaid';

/**
 * Pages (docs/pages-research.md 5): the Page panel's per-pane state, the notes and answers each page collected
 * (the composer's chips), and the API for page info and layout reports.
 */

// ---------- API ----------

export type PageVersion = { n: number; mtime: number };
export type PageInfo = { path: string; name: string; port: number; key: string; versions: PageVersion[]; current: number | null };
export type LayoutIssue = { kind: 'overflow' | 'clipped' | 'overlap'; label: string; selector: string; line?: number; detail?: string };

const pageQuery = (path: string, version?: number | null) => `?path=${encodeURIComponent(path)}${version ? `&version=${version}` : ''}`;

export const pageApi = {
  info: (id: string, path: string, version?: number | null) =>
    api<PageInfo>(`/api/agents/${id}/page${pageQuery(path, version)}`),
  /** The document the panel shows (served through the API, loaded as srcdoc: see docs/pages-research.md 5.3). */
  document: (id: string, path: string, version?: number | null) =>
    api<{ html: string; warnings: string[]; diagramKeys: string[] }>(`/api/agents/${id}/page/document${pageQuery(path, version)}`),
  /** The answers the panel shows, which standalone copies carry (the manager has no other way to know them). */
  answers: (id: string, path: string, answers: PageAnswer[]) =>
    api<{ kept: number }>(`/api/agents/${id}/page/answers${pageQuery(path)}`, { method: 'POST', body: { answers } }),
  diagram: (id: string, path: string, body: { key: string; light: string; dark: string }) =>
    api<{ kept: true }>(`/api/agents/${id}/page/diagrams${pageQuery(path)}`, { method: 'POST', body }),
  /** The page as a standalone HTML file. */
  export: (id: string, path: string, version?: number | null) =>
    apiFile(`/api/agents/${id}/page/export${pageQuery(path, version)}`),
  layout: (id: string, body: { request: string; width: number; height: number; issues: LayoutIssue[]; narrow?: { width: number; height: number; issues: LayoutIssue[] } }) =>
    api<{ taken: boolean }>(`/api/agents/${id}/page/layout`, { method: 'POST', body }),
};

/** Where the pages origin serves a page: the UI's host (127.0.0.1 for localhost, which may resolve to ::1), the pages port. */
export function pageUrl(info: Pick<PageInfo, 'port' | 'key'>): string {
  const host = location.hostname === 'localhost' ? '127.0.0.1' : location.hostname;
  return `${location.protocol}//${host.includes(':') ? `[${host}]` : host}:${info.port}/p/${info.key}`;
}

function norm(p: string): string {
  const s = p.replace(/\\/g, '/').replace(/\/+$/, '');
  return /^[a-zA-Z]:/.test(s) ? s.toLowerCase() : s;
}

export function samePage(a: string, b: string): boolean {
  return norm(a) === norm(b);
}

/** A page's path as the agent knows it: relative to its folder when inside it. */
export function pagePath(path: string, cwd: string): string {
  const p = path.replace(/\\/g, '/');
  const base = cwd.replace(/\\/g, '/').replace(/\/+$/, '');
  return norm(p).startsWith(norm(base) + '/') ? p.slice(base.length + 1) : p;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage blocked: not remembered
  }
}

// ---------- the panel, per pane ----------

/** What a pane's Page panel shows. `path` null: closed. `version` null: the file as it is now. */
export type PagePanelState = { agentId: string | null; path: string | null; title: string | null; version: number | null; width: number | null };
const PANEL_KEY = 'centurion-page-panel';
const CLOSED: PagePanelState = { agentId: null, path: null, title: null, version: null, width: null };

class PagePanelStore {
  private value: PagePanelState[] = [0, 1].map((i) => ({ ...CLOSED, ...(readJson<Partial<PagePanelState>[]>(PANEL_KEY, [])[i] ?? {}) }));
  private readonly listeners = new Set<() => void>();
  get = () => this.value;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  set(pane: number, patch: Partial<PagePanelState>): void {
    const next = [...this.value];
    next[pane] = { ...next[pane], ...patch };
    this.value = next;
    writeJson(PANEL_KEY, next);
    for (const fn of this.listeners) fn();
  }
  open(pane: number, agentId: string, path: string, title: string | null, version: number | null = null): void {
    this.set(pane, { agentId, path, title, version });
  }
  close(pane: number): void {
    this.set(pane, { agentId: null, path: null, title: null, version: null });
  }
  /** Whether the pane shows a page of this agent. */
  isOpen(pane: number, agentId: string): boolean {
    const s = this.value[pane];
    return !!s?.path && s.agentId === agentId;
  }
}

export const pagePanels = new PagePanelStore();

export function usePagePanel(pane: number): PagePanelState {
  return useSyncExternalStore(pagePanels.subscribe, () => pagePanels.get()[pane] ?? CLOSED);
}

// ---------- notes and answers: the composer's chips ----------

/** A note from the bridge (kit/bridge.js). */
export type PageNote = { n: number; kind: 'element' | 'text'; section: string; label?: string; quote?: string; selector: string; line?: number; text: string };
/** A question on the page, as the bridge reports it when the page is ready. */
export type PageQuestion = { key: string; question: string };

/**
 * What one page collected for the next message. `sent`: each answer's JSON when it last went out (or was removed).
 * `questions`: the page's decisions, so the message can name the ones still unanswered.
 */
export type PageInput = {
  path: string;
  title: string | null;
  version: number | null;
  notes: PageNote[];
  answers: PageAnswer[];
  sent: Record<string, string>;
  /** Answer snapshots that went to the agent. Leaving a chip out only updates sent. */
  submitted?: Record<string, string>;
  questions?: PageQuestion[];
};

const INPUT_KEY = (agentId: string) => `centurion-page-input:${agentId}`;
const TOPIC_KEY = (agentId: string) => `centurion-visual-topics:${agentId}`;
const EMPTY: PageInput[] = [];

/** Answers that changed since they last went out. */
export function pendingAnswers(input: PageInput): PageAnswer[] {
  return input.answers.filter((a) => input.sent[a.key] !== JSON.stringify(a));
}

/** The page's decisions with no answer yet (an answer sent earlier counts). */
export function openQuestions(input: PageInput): PageQuestion[] {
  const answered = new Set(input.answers.map((a) => a.key));
  return (input.questions ?? []).filter((q) => !answered.has(q.key));
}

export function hasInput(input: PageInput): boolean {
  return input.notes.length > 0 || pendingAnswers(input).length > 0;
}

class PageInputStore {
  private readonly cache = new Map<string, PageInput[]>();
  private readonly topics = new Map<string, string[]>();
  private readonly listeners = new Set<() => void>();
  private readonly resets = new Set<(agentId: string, path: string, patch: Pick<PageInput, 'notes' | 'submitted'>) => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getTopics(agentId: string): string[] {
    if (!this.topics.has(agentId)) this.topics.set(agentId, readJson<string[]>(TOPIC_KEY(agentId), []));
    return this.topics.get(agentId)!;
  }

  addTopic(agentId: string, title: string): void {
    const topics = this.getTopics(agentId);
    if (!topics.includes(title)) this.saveTopics(agentId, [...topics, title]);
  }

  removeTopics(agentId: string, titles: string[]): void {
    this.saveTopics(agentId, this.getTopics(agentId).filter((title) => !titles.includes(title)));
  }

  private saveTopics(agentId: string, topics: string[]): void {
    this.topics.set(agentId, topics);
    writeJson(TOPIC_KEY(agentId), topics);
    for (const fn of this.listeners) fn();
  }

  get(agentId: string): PageInput[] {
    let list = this.cache.get(agentId);
    if (!list) {
      list = readJson<PageInput[]>(INPUT_KEY(agentId), []).filter((i) => i && typeof i.path === 'string');
      this.cache.set(agentId, list.length ? list : EMPTY);
    }
    return this.cache.get(agentId)!;
  }

  find(agentId: string, path: string): PageInput | undefined {
    return this.get(agentId).find((i) => samePage(i.path, path));
  }

  update(agentId: string, path: string, patch: Partial<Omit<PageInput, 'path'>>): void {
    const list = this.get(agentId);
    const at = list.findIndex((i) => samePage(i.path, path));
    const base: PageInput = at >= 0 ? list[at] : { path, title: null, version: null, notes: [], answers: [], sent: {} };
    const next = [...list];
    const item = { ...base, ...patch };
    if (at >= 0) next[at] = item;
    else next.push(item);
    this.save(agentId, next);
  }

  /** Clear the input sent in a message, or leave the page's current input out of the composer. */
  clear(agentId: string, path: string, submitted?: PageInput): void {
    const input = this.find(agentId, path);
    if (!input) return;
    const answers = submitted ? pendingAnswers(submitted) : input.answers;
    const snapshots = Object.fromEntries(answers.map((a) => [a.key, JSON.stringify(a)]));
    const sentNotes = new Set(submitted?.notes.map((note) => JSON.stringify(note)));
    const notes = submitted ? input.notes.filter((note) => !sentNotes.has(JSON.stringify(note))) : [];
    const patch = { notes, submitted: submitted ? { ...input.submitted, ...snapshots } : input.submitted };
    this.update(agentId, path, { ...patch, sent: submitted ? { ...input.sent, ...snapshots } : snapshots });
    for (const fn of this.resets) fn(agentId, path, patch);
  }

  /** Open panels update notes and fold answers after a composer send. */
  onClear(fn: (agentId: string, path: string, patch: Pick<PageInput, 'notes' | 'submitted'>) => void): () => void {
    this.resets.add(fn);
    return () => this.resets.delete(fn);
  }

  private save(agentId: string, list: PageInput[]): void {
    // Pages with nothing collected and nothing sent are dropped.
    const kept = list.filter((i) => i.notes.length || i.answers.length);
    this.cache.set(agentId, kept.length ? kept : EMPTY);
    writeJson(INPUT_KEY(agentId), kept.length ? kept.slice(-20) : null);
    for (const fn of this.listeners) fn();
  }
}

export const pageInputs = new PageInputStore();

/** The pages of this agent with notes or answers waiting for the next message. */
export function usePageChips(agentId: string): PageInput[] {
  const list = useSyncExternalStore(pageInputs.subscribe, () => pageInputs.get(agentId));
  return list.filter(hasInput);
}

export function useVisualChips(agentId: string): string[] {
  return useSyncExternalStore(pageInputs.subscribe, () => pageInputs.getTopics(agentId));
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function pageName(input: Pick<PageInput, 'title' | 'path'>): string {
  return input.title?.trim() || input.path.replace(/\\/g, '/').split('/').pop() || input.path;
}

/** What a page waits to send: its notes, its answers that changed, and the questions still open. */
export function pageCounts(input: PageInput): { notes: number; answers: number; open: number } {
  const answers = pendingAnswers(input).length;
  return { notes: input.notes.length, answers, open: answers ? openQuestions(input).length : 0 };
}

/** "2 notes · 1 answer · 3 open" */
export function pageCountLabel(input: PageInput): string {
  const { notes, answers, open } = pageCounts(input);
  return [notes > 0 && plural(notes, 'note'), answers > 0 && plural(answers, 'answer'), open > 0 && `${open} open`].filter(Boolean).join(' · ');
}

function quoteText(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function answerLine(a: PageAnswer): string {
  return formatAnswer(a.key, a.question, a.text === undefined ? a : { choices: [], other: a.text, remarks: {} });
}

function noteLine(n: PageNote, i: number): string {
  const on = n.kind === 'text' ? `on “${quoteText(n.quote ?? '')}”` : `on ${n.label ?? n.selector}`;
  const where = n.line ? `line ${n.line}` : n.selector;
  return `${i + 1}. [${n.section}] ${on} (${where}): ${n.text.trim()}`;
}

/** The structured block a page's input becomes in the message: the page and version, the answers, the notes with where. */
export function formatPageInput(input: PageInput, cwd: string): string {
  const head = `[Page ${pagePath(input.path, cwd)}${input.version ? ` · version ${input.version}` : ''}${input.title ? ` · “${input.title}”` : ''}]`;
  const out = [head];
  const answers = pendingAnswers(input);
  if (answers.length) {
    out.push('Answers:', ...answers.map(answerLine));
    const open = openQuestions(input);
    if (open.length) out.push(`Not answered: ${open.map((q) => `${q.question || q.key} [${q.key}]`).join('; ')}`);
  }
  if (input.notes.length) out.push('Notes:', ...input.notes.map(noteLine));
  return out.join('\n');
}

// ---------- the standalone copy ----------

type DiagramResult = { svg: string } | { error: string };
type PendingDiagram = {
  source: string;
  renders: Partial<Record<DiagramTheme, Promise<DiagramResult>>>;
  visible?: Promise<void[]>;
  report?: Promise<void>;
};

/** One loaded document's diagrams. The visible frame and the layout probe can reuse the same renders. */
export function pageDiagramRenders(agentId: string, path: string, keys: string[]) {
  const allowed = new Set(keys);
  const entries = new Map<string, PendingDiagram>();
  const render = (key: string, entry: PendingDiagram, theme: DiagramTheme) => entry.renders[theme] ??= (
    entry.source.length > 50_000
      ? Promise.resolve({ error: 'The diagram source exceeds Mermaid’s size limit.' })
      : renderMermaid(entry.source, { theme, key }).then(
        (svg): DiagramResult => ({ svg }),
        (err: unknown): DiagramResult => ({ error: (err instanceof Error ? err.message : String(err)).slice(0, 500) }),
      )
  );
  const report = (key: string, entry: PendingDiagram) => entry.report ??= entry.visible!.then(async () => {
    const [light, dark] = await Promise.all([render(key, entry, 'light'), render(key, entry, 'dark')]);
    if ('svg' in light && 'svg' in dark) await pageApi.diagram(agentId, path, { key, light: light.svg, dark: dark.svg });
  }).catch((err: unknown) => {
    // Save as HTML can retry a report that failed in the background.
    delete entry.report;
    throw err;
  });

  return {
    draw(theme: DiagramTheme, diagrams: unknown[], main: boolean, reply: (key: string, result: DiagramResult) => void) {
      const requested = new Map<string, PendingDiagram>();
      for (const diagram of diagrams) {
        const { key, source } = (diagram ?? {}) as { key?: unknown; source?: unknown };
        if (typeof key !== 'string' || !allowed.has(key) || typeof source !== 'string') continue;
        const entry = entries.get(key) ?? { source, renders: {} };
        entries.set(key, entry);
        requested.set(key, entry);
      }
      const visible = Promise.all([...requested].map(([key, entry]) => render(key, entry, theme).then((result) => reply(key, result))));
      // Draw the active theme first so the panel and the layout check do not wait for the export variants.
      if (main) for (const [key, entry] of requested) {
        entry.visible = visible;
        void report(key, entry).catch(() => {});
      }
    },
    async report() {
      await Promise.all([...entries].flatMap(([key, entry]) => entry.visible ? [report(key, entry)] : []));
    },
  };
}

const reports = new Map<string, number>();

/** Tells the manager a page's answers once typing pauses, for `export_page`. */
export function reportAnswers(agentId: string, path: string, answers: PageAnswer[]): void {
  const key = requestKey(agentId, path);
  window.clearTimeout(reports.get(key));
  reports.set(key, window.setTimeout(() => void pageApi.answers(agentId, path, answers).catch(() => {}), 400));
}

/**
 * Saves the version shown as a standalone HTML file. `answers`: what the page shows now (the current version), or
 * null for an earlier version, which has none.
 */
export async function saveCopy(agentId: string, path: string, version: number | null, answers: PageAnswer[] | null, diagrams: ReturnType<typeof pageDiagramRenders>, name: string): Promise<void> {
  if (answers) window.clearTimeout(reports.get(requestKey(agentId, path)));
  await Promise.all([diagrams.report(), answers && pageApi.answers(agentId, path, answers)]);
  const url = URL.createObjectURL(await pageApi.export(agentId, path, version));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ---------- layout requests ----------

/** `show_page` waits for a panel to measure: the request per agent and page, until a panel answers it. */
export const layoutRequests = new Map<string, string>();
export const requestKey = (agentId: string, path: string) => `${agentId}\n${norm(path)}`;

/** Where the reader was on each page, so a reload comes back there (this tab only). */
export const pageScroll = new Map<string, number>();

// ---------- requests to open a page (the transcript's "Opened page" line) ----------

export type PageOpenRequest = { agentId: string; path: string; title: string | null };
const openListeners = new Set<(r: PageOpenRequest) => void>();

export const pageLinks = {
  open(r: PageOpenRequest): void {
    for (const fn of openListeners) fn(r);
  },
  on(fn: (r: PageOpenRequest) => void): () => void {
    openListeners.add(fn);
    return () => openListeners.delete(fn);
  },
};
