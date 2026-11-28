import { useSyncExternalStore } from 'react';
import { answerRemarks, type Answer } from '../../src/answers';
import type { AnswerInput, CorrectionInput, QuestionSetAnswers } from '../../src/decisions';
import type { VisualEvent, VisualQuestionState } from '../../src/visualrender';
import type { QuestionSet } from './api';
import { store, useManager } from './store';

// Older inline drafts recorded the status when their answer control was opened.
export type Draft = { choices: string[]; text: string; other?: boolean; remarks?: Record<string, string>; editing?: true | QuestionSet['status'] };
type Drafts = {
  drafts: Record<string, Draft>;
  corrections: Record<string, string>;
  // An accepted composer send can finish before its questions SSE event arrives.
  submitted?: { before: QuestionSet; answers: AnswerInput[] };
};
export type AnswerChip = {
  title: string;
  changed: number;
  payload: QuestionSetAnswers & { corrections: CorrectionInput[] };
  source: Drafts;
};

export const emptyDraft: Draft = { choices: [], text: '' };
const empty: Drafts = { drafts: {}, corrections: {} };
const cache = new Map<string, Drafts>();
const listeners = new Set<() => void>();
let revision = 0;
let sending: ReadonlySet<string> = new Set();

const key = (setId: string) => `centurion-answers:${setId}`;

// Keep the existing tab-local storage and format for drafts created before composer chips.
function read(setId: string): Drafts {
  const cached = cache.get(setId);
  if (cached) return cached;
  let state = empty;
  try {
    const raw = sessionStorage.getItem(key(setId));
    if (raw) state = JSON.parse(raw);
  } catch {
    // Storage is a convenience only.
  }
  cache.set(setId, state);
  return state;
}

function publish(): void {
  for (const listener of listeners) listener();
}

function save(setId: string, state: Drafts): void {
  cache.set(setId, state);
  try {
    if (Object.keys(state.drafts).length || Object.keys(state.corrections).length) {
      sessionStorage.setItem(key(setId), JSON.stringify({ drafts: state.drafts, corrections: state.corrections }));
    } else sessionStorage.removeItem(key(setId));
  } catch {
    // Storage is a convenience only.
  }
  revision += 1;
  publish();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useQuestionDrafts(setId?: string): Drafts {
  return useSyncExternalStore(subscribe, () => setId ? read(setId) : empty);
}

export function getDraft(state: Drafts, id: string): Draft | undefined {
  return Object.hasOwn(state.drafts, id) ? state.drafts[id] : undefined;
}

export function isEditing(set: QuestionSet, draft: Draft | undefined): boolean {
  return draft?.editing === true || draft?.editing === set.status;
}

export function setQuestionDraft(setId: string, id: string, draft: Draft): void {
  const state = read(setId);
  const editing = draft.editing ?? getDraft(state, id)?.editing;
  save(setId, { ...state, drafts: { ...state.drafts, [id]: { ...draft, editing } } });
}

export function setCorrection(setId: string, id: string, text?: string): void {
  const state = read(setId);
  const corrections = { ...state.corrections, [id]: text ?? '' };
  if (text === undefined) delete corrections[id];
  save(setId, { ...state, corrections });
}

export function clearQuestionDrafts(setId: string): void {
  save(setId, empty);
}

export function inlineQuestionState(set: QuestionSet | undefined, state: Drafts, key: string, setAsideOpen = false): VisualQuestionState | undefined {
  const question = set?.questions.find((q) => q.id === key);
  if (!set || !question) return;
  if (set.status === 'dropped') return { ...emptyDraft, mode: 'dropped' };
  const draft = getDraft(state, key);
  if (draft && isEditing(set, draft)) return { ...draft, other: draft.other ?? !!draft.text, mode: 'open' };
  const sent = state.submitted?.before === set ? state.submitted.answers.find((answer) => answer.questionId === key) : undefined;
  const answer = sent ?? question.answer;
  if (answer) {
    const other = sent && sent.other === undefined ? sent.text : answer.other;
    return { choices: answer.choices ?? [], text: other ?? '', other: other != null, remarks: answer.remarks, mode: 'answered' };
  }
  if (set.status === 'chat' && !setAsideOpen) return { ...emptyDraft, mode: 'chat' };
  return { ...(draft ?? emptyDraft), other: draft?.other ?? !!draft?.text, mode: 'open' };
}

export function editInlineQuestion(set: QuestionSet, event: Extract<VisualEvent, { type: 'answer' | 'edit-answer' }>, setAsideOpen = false): void {
  const state = read(set.id);
  const current = inlineQuestionState(set, state, event.key, setAsideOpen);
  if (!current || current.mode === 'dropped') return;
  if (event.type === 'edit-answer') {
    const draft = current.mode === 'chat' ? getDraft(state, event.key) ?? current : current;
    setQuestionDraft(set.id, event.key, { choices: draft.choices, text: draft.text, other: draft.other, remarks: draft.remarks, editing: true });
  } else if (current.mode === 'open') {
    setQuestionDraft(set.id, event.key, { choices: event.choices, text: event.text, other: event.other, remarks: event.remarks });
  }
}

export function answerChip(set: QuestionSet, source: Drafts): AnswerChip | undefined {
  if (set.status === 'dropped') return;
  const answers: AnswerInput[] = [];
  let changed = 0;
  for (const q of set.questions) {
    const draft = getDraft(source, q.id);
    if (!draft) continue;
    const other = draft.other === false ? null : draft.text.trim() || null;
    const remarks = answerRemarks(draft.choices, draft.remarks);
    if (!draft.choices.length && !other) continue;
    if (q.answer) {
      if (!isEditing(set, draft)) continue;
      const sameChoices = draft.choices.length === q.answer.choices.length && q.answer.choices.every((choice, i) => choice === draft.choices[i]);
      const oldRemarks = answerRemarks(q.answer.choices, q.answer.remarks);
      const sameRemarks = Object.keys(remarks).length === Object.keys(oldRemarks).length
        && Object.keys(remarks).every((key) => Object.hasOwn(oldRemarks, key) && oldRemarks[key] === remarks[key]);
      if (sameChoices && other === q.answer.other && sameRemarks) continue;
      changed += 1;
    }
    // Older reply drafts could have a single choice and free text at the same time.
    const legacyText = q.kind === 'single' && draft.other === undefined && draft.choices.length && other;
    const answer: Answer = { choices: draft.choices, other, remarks };
    answers.push(legacyText
      ? { questionId: q.id, choices: answer.choices, text: legacyText, remarks }
      : { questionId: q.id, ...answer });
  }
  const corrections = set.resolved.flatMap((q) => {
    const text = Object.hasOwn(source.corrections, q.id) ? source.corrections[q.id].trim() : '';
    return text ? [{ questionId: q.id, text }] : [];
  });
  if (answers.length || corrections.length) return { title: set.title, changed, payload: { setId: set.id, answers, corrections }, source };
}

export function useAnswerChips(agentId: string): AnswerChip[] {
  const { questionSets } = useManager();
  useSyncExternalStore(subscribe, () => revision);
  const chips: AnswerChip[] = [];
  for (const set of questionSets.values()) {
    if (set.orchestratorId !== agentId || set.status === 'dropped') continue;
    const chip = answerChip(set, read(set.id));
    if (chip) chips.push(chip);
  }
  return chips;
}

export function useAnswerSends(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, () => sending);
}

/** Both send controls share a lock for the sets they submit and clear only the drafts they sent. */
export async function sendAnswerChips(chips: AnswerChip[], send: () => Promise<void>): Promise<void> {
  if (!chips.length) return send();
  const ids = chips.map((chip) => chip.payload.setId);
  if (ids.some((id) => sending.has(id))) return;
  const before = store.getState().questionSets;
  sending = new Set([...sending, ...ids]);
  publish();
  try {
    await send();
    for (const { payload, source } of chips) {
      const current = read(payload.setId);
      const drafts = { ...current.drafts };
      const corrections = { ...current.corrections };
      for (const { questionId } of payload.answers) {
        const draft = getDraft(current, questionId);
        if (draft === getDraft(source, questionId)) delete drafts[questionId];
        else if (draft) drafts[questionId] = { ...draft, editing: true };
      }
      for (const { questionId } of payload.corrections) {
        if (corrections[questionId] === source.corrections[questionId]) delete corrections[questionId];
      }
      const previous = before.get(payload.setId);
      const submitted = previous && store.getState().questionSets.get(payload.setId) === previous
        ? { before: previous, answers: payload.answers }
        : undefined;
      save(payload.setId, { drafts, corrections, submitted });
    }
  } finally {
    const next = new Set(sending);
    for (const id of ids) next.delete(id);
    sending = next;
    publish();
  }
}
