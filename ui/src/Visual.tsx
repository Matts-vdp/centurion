import { useEffect, useMemo, useRef } from 'react';
import type { AgentRecord } from './api';
import { baseName, fileLinks, filesApi, joinPath, locate, type Root } from './fileStore';
import { highlight, language, languageOf } from './highlight';
import { pageInputs } from './pageStore';
import { editInlineQuestion, inlineQuestionState, useQuestionDrafts } from './questionDrafts';
import { useManager } from './store';
import { splitFileLink } from '../../src/visual';
import { defaultLinkInfo, renderVisual, syncVisualQuestions, type VisualHost, type VisualLinkInfo } from '../../src/visualrender';

export const questionAnchor = (setId: string, key: string) => `ask-${encodeURIComponent(setId)}:${encodeURIComponent(key)}`;

/** What a visual needs from the transcript: links to experts and files. */
export type VisualCtx = {
  agent: AgentRecord;
  agents: Map<string, AgentRecord>;
  onSelect: (id: string) => void;
};

/**
 * A visual in the transcript (docs/visuals-research.md, docs/visual-blocks-plan.md 3.4): a thin wrapper that mounts
 * the shared renderer (src/visualrender.ts, styled by src/visual.css) and answers its questions from the app: links
 * open experts and files (the link events in fileStore.ts), code is highlighted like the Files panel, and images and
 * files come from the Files API.
 *
 * `block`: a ```visual block in the reply, parsed leniently. While its turn runs (`live`), a block with errors
 * shows "Drawing…", since the Stop hook's fix may still replace it; after the turn it draws what it can, with a
 * note and the source a click away. Without `block` (an old show_visual call) a broken visual shows its source.
 */
export function VisualView({ title, markup, block = false, live = false, questionSetId, ...ctx }: { title?: string; markup: string; block?: boolean; live?: boolean; questionSetId?: string } & VisualCtx) {
  const ref = useRef<HTMLDivElement>(null);
  const { questionSets } = useManager();
  const set = questionSetId ? questionSets.get(questionSetId) : undefined;
  const drafts = useQuestionDrafts(questionSetId);
  const questionHost = useRef<Pick<VisualHost, 'question' | 'questionAnchor' | 'onEvent'>>({});
  questionHost.current = {
    question: (key) => inlineQuestionState(set, drafts, key),
    questionAnchor: (key) => questionSetId && questionAnchor(questionSetId, key),
    onEvent: (event) => {
      if (set && (event.type === 'answer' || event.type === 'edit-answer')) editInlineQuestion(set, event);
    },
  };
  // The host reads the latest agents through a ref, so a new agents map doesn't redraw (and fold up) the visual.
  const now = useRef(ctx);
  now.current = ctx;
  const host = useMemo(() => ({
    ...transcriptHost(() => now.current, (event) => questionHost.current.onEvent?.(event)),
    question: (key: string) => questionHost.current.question?.(key),
    questionAnchor: (key: string) => questionHost.current.questionAnchor?.(key),
  }), []);
  const agentId = ctx.agent.id;
  // Expert links read the agent list when drawn: redraw when the chat's experts change.
  const experts = useMemo(() => {
    const rootId = ctx.agent.parentId ?? ctx.agent.id;
    return [...ctx.agents.values()].filter((a) => a.id === rootId || a.parentId === rootId).map((a) => `${a.id}:${a.name}`).join(',');
  }, [ctx.agents, ctx.agent.parentId, ctx.agent.id]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.replaceChildren(renderVisual(markup, { title, block, live, host }));
  }, [markup, title, block, live, host, agentId, experts]);
  useEffect(() => {
    const figure = ref.current?.firstElementChild;
    if (figure instanceof HTMLElement) syncVisualQuestions(figure);
  }, [set, drafts, questionSetId]);
  return <div className="visual-mount" ref={ref} data-question-set={questionSetId} />;
}

/** The renderer's host in the transcript. */
function transcriptHost(ctx: () => VisualCtx, questionEvent: NonNullable<VisualHost['onEvent']>): VisualHost {
  const absolute = (p: string) => (/^([a-zA-Z]:[\\/]|[\\/])/.test(p) ? p : joinPath(ctx().agent.cwd, p));
  const file = (link: string) => {
    const { path, line } = splitFileLink(link);
    return { full: absolute(path), name: baseName(path.replace(/\\/g, '/')), line };
  };
  return {
    cardChips: true,
    describeLink(link): VisualLinkInfo | null {
      if (link.startsWith('expert:')) {
        const target = findAgent(link.slice(7).trim(), ctx());
        return target ? { label: target.name, title: `Open ${target.name}` } : null;
      }
      if (link.startsWith('file:')) {
        const { full, name, line } = file(link);
        return { label: line ? `${name}:${line}` : name, title: `${full}${line ? `:${line}` : ''}\nOpen in the Files panel` };
      }
      return defaultLinkInfo(link);
    },
    onEvent(event) {
      if (event.type === 'chip') {
        pageInputs.addTopic(ctx().agent.id, event.title);
        return true;
      }
      if (event.type !== 'link') return questionEvent(event);
      return followVisualLink(event.link, ctx());
    },
    highlight: (text, hint) => highlight(text, language(hint.lang) ?? (hint.file ? languageOf(hint.file) : null)),
    async loadFile(p) {
      const id = ctx().agent.id;
      const at = locate(await rootsOf(id), absolute(p));
      if (!at) throw new Error('outside the folders');
      const key = `${id}:${at.root}:${at.path}`;
      let text = files.get(key);
      if (!text) {
        text = filesApi.read(id, at.root, at.path).then((c) => {
          if (c.kind !== 'text' || c.truncated) throw new Error('not a text file');
          return c.text;
        });
        text.catch(() => files.delete(key));
        files.set(key, text);
        // Read again after a while: the file may change while the transcript stays open.
        setTimeout(() => files.delete(key), 60_000);
      }
      return text;
    },
    async imageUrl(p) {
      const id = ctx().agent.id;
      const at = locate(await rootsOf(id), absolute(p));
      return at ? filesApi.rawUrl(id, at.root, at.path, 0) : null;
    },
  };
}

/** The transcript's file and expert link events, also used by the HTML bridge. */
export function followVisualLink(link: string, ctx: VisualCtx): boolean {
  if (link.startsWith('expert:')) {
    const target = findAgent(link.slice(7).trim(), ctx);
    if (target) ctx.onSelect(target.id);
    return true;
  }
  if (link.startsWith('file:')) {
    const { path, line } = splitFileLink(link);
    if (path) {
      const full = /^([a-zA-Z]:[\\/]|[\\/])/.test(path) ? path : joinPath(ctx.agent.cwd, path);
      fileLinks.open({ agentId: ctx.agent.id, path: full, mode: 'file', line });
    }
    return true;
  }
  return false;
}

/** Each agent's file roots, fetched once, to turn a path into the Files API's. */
const rootsByAgent = new Map<string, Promise<Root[]>>();
/** Files read for code excerpts, shared by the visuals of a transcript. */
const files = new Map<string, Promise<string>>();

function rootsOf(id: string): Promise<Root[]> {
  let roots = rootsByAgent.get(id);
  if (!roots) {
    roots = filesApi.roots(id).then((r) => r.roots);
    roots.catch(() => rootsByAgent.delete(id));
    rootsByAgent.set(id, roots);
  }
  return roots;
}

/** An agent in the same chat (the chat itself or one of its experts), by id or name. */
function findAgent(nameOrId: string, ctx: VisualCtx): AgentRecord | null {
  const rootId = ctx.agent.parentId ?? ctx.agent.id;
  const wanted = nameOrId.toLowerCase();
  for (const a of ctx.agents.values()) {
    if (a.id !== rootId && a.parentId !== rootId) continue;
    if (a.id.toLowerCase() === wanted || a.name.toLowerCase() === wanted) return a;
  }
  return null;
}
