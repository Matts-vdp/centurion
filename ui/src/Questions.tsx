import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { renderAsk, syncVisualQuestions, type VisualHost } from '../../src/visualrender';
import { commands, type AgentRecord, type QuestionSet, type UserQuestion } from './api';
import { expertStatus } from './Delegation';
import { ChatIcon, CheckIcon, Chevron, OpenIcon } from './icons';
import { AgentMark } from './Mark';
import { agentState, clock, folderName } from './status';
import { lastSeen, store, useManager } from './store';
import { continueList, indentList } from './listInput';
import { answerChip, editInlineQuestion, getDraft, inlineQuestionState, isEditing, sendAnswerChips, setCorrection, useAnswerSends, useQuestionDrafts } from './questionDrafts';

type Props = {
  setId: string;
  orchestrator: AgentRecord;
  agents: Map<string, AgentRecord>;
  now: number;
  onSelect: (id: string) => void;
  run: (a: () => Promise<unknown>) => Promise<void>;
};

/** The ask_user block can send its own set. The composer uses the same drafts. */
export function QuestionSetView({ setId, orchestrator, agents, now, onSelect, run }: Props) {
  const { questionSets } = useManager();
  const set = questionSets.get(setId);
  const drafts = useQuestionDrafts(setId);
  const { corrections } = drafts;
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const busy = useAnswerSends().has(setId);

  if (!set) return null;
  // In a fork, the questions stay with the chat that asked them.
  if (set.orchestratorId !== orchestrator.id || set.status === 'dropped') {
    const owner = agents.get(set.orchestratorId);
    return (
      <div className="foreign-object">
        Questions{set.status === 'dropped' ? ', rewound away' : owner ? ` from ${owner.name}` : ''} · {set.title}
      </div>
    );
  }
  const answeredCount = set.questions.filter((q) => q.answer).length;
  const total = set.questions.length;
  const chip = answerChip(set, drafts);
  const show = expanded ?? (!!chip || Object.keys(corrections).length > 0 || set.questions.some((q) => isEditing(set, getDraft(drafts, q.id))));

  // The user replied in the chat instead: one line, still answerable once opened.
  const setAside = set.status === 'chat';
  if (setAside && !show) {
    return (
      <button className="questions-folded set-aside" data-question-set={setId} onClick={() => setExpanded(true)} title="You replied in the chat. Open to answer here anyway.">
        <ChatIcon size={14} />
        <span className="questions-folded-title">{set.title}</span>
        <span className="questions-folded-meta">· answered in the chat</span>
        <Chevron open={false} size={14} />
      </button>
    );
  }

  // Everything answered: one line that opens on click.
  if (set.status === 'answered' && !show) {
    const routedDone = set.routed.filter((q) => q.answer).length;
    const parts = [`${total} by you`];
    if (set.resolved.length) parts.push(`${set.resolved.length} by ${orchestrator.name}`);
    if (set.routed.length) parts.push(`${routedDone} of ${set.routed.length} by other repos`);
    return (
      <button className="questions-folded" data-question-set={setId} onClick={() => setExpanded(true)}>
        <CheckIcon size={14} />
        <span className="questions-folded-title">{set.title}</span>
        <span className="questions-folded-meta">· {parts.join(', ')}</span>
        <Chevron open={false} size={14} />
      </button>
    );
  }

  const open = set.questions.filter((q) => !q.answer || isEditing(set, getDraft(drafts, q.id)));
  const ready = chip?.payload.answers.length ?? 0;
  const correctionCount = chip?.payload.corrections.length ?? 0;
  const sendCount = ready + correctionCount;

  const send = () => {
    if (!chip) return;
    const { answers, corrections } = chip.payload;
    return run(() => sendAnswerChips([chip], async () => {
      store.upsertQuestions(await commands.answerQuestions(setId, answers, corrections));
    }));
  };

  return (
    <section className="questions" data-question-set={setId} aria-label={set.title}>
      <div className="plan-head">
        <h3 className="plan-title">{set.title}</h3>
        <span className={`plan-state${answeredCount < total && !setAside ? ' waiting' : ''}`}>
          {setAside ? 'Answered in the chat · ' : ''}
          {answeredCount} of {total} answered
        </span>
        {(set.status === 'answered' || setAside) && (
          <button className="icon-button" aria-label="Fold" onClick={() => setExpanded(false)}>
            <Chevron open size={14} />
          </button>
        )}
      </div>
      <div className="plan-progress" aria-hidden="true">
        {set.questions.map((q) => <span key={q.id} className={`segment ${q.answer ? 'done' : chip?.payload.answers.some((a) => a.questionId === q.id) ? 'ready' : 'pending'}`} />)}
      </div>

      <div className="question-list">
        {set.questions.map((q) => (
          <QuestionControl
            key={`${set.id}:${q.id}`}
            question={q}
            set={set}
            drafts={drafts}
            asker={q.from ? agents.get(q.from) : undefined}
          />
        ))}
      </div>

      {set.resolved.length > 0 && (
        <Group label={`Answered by ${orchestrator.name}`} count={set.resolved.length} initiallyOpen={set.resolved.some((r) => Object.hasOwn(corrections, r.id))}>
          {set.resolved.map((r) => {
            const correcting = Object.hasOwn(corrections, r.id);
            return (
              <div key={r.id} className="side-question">
                <div className="side-q">{r.question}</div>
                <div className="side-a">{r.answer}</div>
                <div className="side-meta">
                  {r.source && <span>from {r.source}</span>}
                  {r.correction && <span>you corrected it at {clock(r.correction.at)}: {r.correction.text}</span>}
                  {!correcting && (
                    <button className="link-button" onClick={() => setCorrection(setId, r.id, '')}>
                      Correct
                    </button>
                  )}
                </div>
                {correcting && (
                  <div className="correction">
                    <textarea
                      rows={2}
                      autoFocus
                      placeholder="What is the right answer?"
                      value={corrections[r.id]}
                      onKeyDown={(e) => continueList(e) || indentList(e)}
                      onChange={(e) => setCorrection(setId, r.id, e.target.value)}
                    />
                    <button
                      className="link-button"
                      onClick={() => setCorrection(setId, r.id)}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </Group>
      )}

      {set.routed.length > 0 && (
        <Group label="Sent to another repo" count={set.routed.length}>
          {set.routed.map((r) => {
            const expert = agents.get(r.expertId);
            return (
              <div key={r.id} className="side-question">
                <div className="side-q">{r.question}</div>
                {expert && <RoutedStatus expert={expert} since={Date.parse(set.createdAt)} answer={r.answer} agents={agents} now={now} onSelect={onSelect} />}
              </div>
            );
          })}
        </Group>
      )}

      {(open.length > 0 || correctionCount > 0) && (
        <div className="plan-foot">
          <span className="plan-foot-text">
            {ready} of {open.length} ready.{ready < open.length ? ' Unanswered questions stay open here.' : ''}
            {open.some((q) => q.kind !== 'text' && q.options.length) && (
              <span className="questions-keys">
                <kbd className="key">1</kbd>–<kbd className="key">9</kbd> picks
              </span>
            )}
          </span>
          <button className="button primary" disabled={sendCount === 0 || busy} onClick={() => void send()}>
            Send {sendCount} answer{sendCount === 1 ? '' : 's'}
          </button>
        </div>
      )}
    </section>
  );
}

function QuestionControl({ question, set, drafts, asker }: {
  question: UserQuestion;
  set: QuestionSet;
  drafts: ReturnType<typeof useQuestionDrafts>;
  asker?: AgentRecord;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const current = useRef({ question, set, drafts });
  current.current = { question, set, drafts };
  useLayoutEffect(() => {
    const mount = ref.current;
    if (!mount) return;
    const q = current.current.question;
    const host: VisualHost = {
      question: (key) => inlineQuestionState(current.current.set, current.current.drafts, key, true),
      onEvent: (event) => {
        if (event.type === 'answer' || event.type === 'edit-answer') editInlineQuestion(current.current.set, event, true);
      },
    };
    // The definition is fixed for the lifetime of the keyed question. Answer updates sync the same DOM.
    mount.replaceChildren(renderAsk({
      type: 'ask', key: q.id, title: q.question, line: 0, multiple: q.kind === 'multi',
      children: (q.kind === 'text' ? [] : q.options).map((option) => ({
        type: 'choice', key: option.key ?? option.label, title: option.label, text: option.detail,
        suggested: option.suggested, line: 0, children: [],
      })),
    }, { host, context: q.context }));
  }, []);
  useLayoutEffect(() => {
    const control = ref.current?.firstElementChild;
    if (control instanceof HTMLElement) syncVisualQuestions(control);
  }, [set, drafts]);

  return (
    <div className="question">
      {asker && (
        <div className="question-asker">
          <AgentMark agent={asker} size={18} />
          <span>{asker.name} asks</span>
        </div>
      )}
      <div ref={ref} onKeyDown={(event) => {
        if (!(event.target instanceof HTMLTextAreaElement)) return;
        const edit = { ...event, currentTarget: event.target, preventDefault: () => event.preventDefault() };
        continueList(edit) || indentList(edit);
      }} />
    </div>
  );
}

function Group({ label, count, children, initiallyOpen = false }: { label: string; count: number; children: ReactNode; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <div className={`side-group${open ? ' open' : ''}`}>
      <button className="side-group-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Chevron open={open} size={14} />
        <span>
          {label} · {count}
        </span>
      </button>
      {open && <div className="side-group-body">{children}</div>}
    </div>
  );
}

function RoutedStatus({
  expert,
  since,
  answer,
  agents,
  now,
  onSelect,
}: {
  expert: AgentRecord;
  since: number;
  answer?: { text: string; at: string };
  agents: Map<string, AgentRecord>;
  now: number;
  onSelect: (id: string) => void;
}) {
  const { activity } = useManager();
  const seen = lastSeen.use();
  const s = expertStatus(expert, since, true, now, (a) => agentState(a, agents, seen, activity.get(a.id), now).sentence);
  return (
    <>
      <div className="side-meta">
        <AgentMark agent={expert} state={answer ? 'unread' : s.state} size={18} />
        <span className="side-expert">{expert.name}</span>
        <span className="mono">{folderName(expert.cwd)}</span>
        {!answer && <span className={`status-${s.tone}`}>{s.text}</span>}
        <button className="link-button" onClick={() => onSelect(expert.id)}>
          Open <OpenIcon size={12} />
        </button>
      </div>
      {answer && <div className="side-a">{answer.text}</div>}
    </>
  );
}
