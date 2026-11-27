import { randomUUID } from 'node:crypto';
import {
  query,
  type HookCallback,
  type Options,
  type Query,
  type SDKMessage,
  type SDKResultMessage,
  type SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { EFFORT_LEVELS, isHeld, type AgentRecord, type ContextUsage, type EffortLevel, type QueuedMessage, type Reply } from './types.js';
import { findVisualBlocks, resolveTurn, type TurnText } from './visualblocks.js';
import type { VisualAsk } from './visual.js';

const MAX_REPLIES = 20;

export type InputUsage = {
  input_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null;
};

/** The cache TTL a call wrote with, or null when it wrote nothing (a pure read keeps the entry's TTL). */
export function cacheTtl(u: InputUsage): number | null {
  if ((u.cache_creation?.ephemeral_1h_input_tokens ?? 0) > 0) return 3600;
  if ((u.cache_creation?.ephemeral_5m_input_tokens ?? 0) > 0) return 300;
  return null;
}

function inputTokens(u: InputUsage): number {
  return u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
}

/**
 * Token counts in input-price units: output 5×, cache reads 0.1×, cache writes 1.25× (5 minutes) or
 * 2× (1 hour). These ratios hold for every current Claude model.
 */
function weight(t: { input: number; output: number; read: number; write5m: number; write1h: number }): number {
  return t.input + 5 * t.output + 0.1 * t.read + 1.25 * t.write5m + 2 * t.write1h;
}

/**
 * What this process's calls cost, from a `result` whose `total_cost_usd` (and `modelUsage`) may include
 * cost counters Claude Code restored from an earlier process of the same session. `result.usage` counts only
 * this process's calls, so they get their weighted share of the total. Without restored counters the share
 * is 1 and the total is returned as it is. An estimate when several models with different prices ran.
 */
export function ownCost(result: SDKResultMessage): number {
  const total = result.total_cost_usd ?? 0;
  const u = result.usage as InputUsage & { output_tokens?: number };
  const write = u.cache_creation_input_tokens ?? 0;
  const write1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const own = weight({
    input: u.input_tokens ?? 0,
    output: u.output_tokens ?? 0,
    read: u.cache_read_input_tokens ?? 0,
    write5m: write - write1h,
    write1h,
  });
  let all = 0;
  for (const m of Object.values(result.modelUsage ?? {})) {
    const w1h = m.cacheCreationEphemeral1hInputTokens ?? 0;
    all += weight({ input: m.inputTokens, output: m.outputTokens, read: m.cacheReadInputTokens, write5m: m.cacheCreationInputTokens - w1h, write1h: w1h });
  }
  if (all <= 0 || own >= all * 0.999) return total;
  return total * (own / all);
}

/** Async iterable the SDK reads user messages from; we push one per turn. */
export class InputChannel implements AsyncIterable<SDKUserMessage> {
  private buffer: SDKUserMessage[] = [];
  private waiters: ((r: IteratorResult<SDKUserMessage>) => void)[] = [];
  private closed = false;

  push(message: SDKUserMessage): void {
    const waiter = this.waiters.shift();
    if (waiter) waiter({ value: message, done: false });
    else this.buffer.push(message);
  }

  close(): void {
    this.closed = true;
    for (const waiter of this.waiters) waiter({ value: undefined, done: true });
    this.waiters = [];
  }

  [Symbol.asyncIterator](): AsyncIterator<SDKUserMessage> {
    return {
      next: () => {
        const value = this.buffer.shift();
        if (value) return Promise.resolve({ value, done: false });
        if (this.closed) return Promise.resolve({ value: undefined, done: true });
        return new Promise((resolve) => this.waiters.push(resolve));
      },
    };
  }
}

/** The model and effort a process should run with (after fallbacks); undefined = Claude Code's default. */
export type RunSettings = { model?: string; effort?: EffortLevel };

export type RuntimeHooks = {
  buildOptions(rec: AgentRecord): Options;
  /** What `model` and `effort` resolve to for this agent; applied to a live process before its next turn. */
  runSettings(rec: AgentRecord): RunSettings;
  /** A process started (used to learn the supported models and the folder's commands). */
  onStarted(rec: AgentRecord, q: Query): void;
  onMessage(rec: AgentRecord, message: SDKMessage): void;
  /** What to send for a queued message: its text, or content blocks when it has images. */
  content(rec: AgentRecord, message: QueuedMessage): SDKUserMessage['message']['content'];
  /** A queued message was handed to the agent and its turn starts now. */
  onDeliver(rec: AgentRecord, message: QueuedMessage, content: SDKUserMessage['message']['content']): void;
  /** Called once per handled queue message, also when the turn failed or was stopped. */
  onTurnEnd(rec: AgentRecord, handled: QueuedMessage, reply: Reply, asks: VisualAsk[]): void;
  onChange(rec: AgentRecord): void;
  /**
   * The Stop hook's check of the turn's visual blocks (all of the turn's assistant texts, in order): the reason to
   * send back or the validated inline questions. Without it, no hook is installed.
   */
  checkVisuals?(rec: AgentRecord, texts: string[], corrections: ReadonlySet<number>): Promise<{ reason: string | null; asks: VisualAsk[] }>;
};

/**
 * One agent = one long-lived SDK session. Messages wait in `rec.queue` and are
 * delivered one at a time: the next is sent only after the previous turn's
 * `result` arrives, so every turn maps to exactly one queue entry.
 */
export class AgentRuntime {
  private q: Query | null = null;
  private input: InputChannel | null = null;
  private busy = false;
  private stopping = false;
  private hibernating = false;
  private idleTimer: NodeJS.Timeout | null = null;
  /**
   * total_cost_usd is cumulative per query() call; we add the per-turn difference. A resumed process also
   * starts from the cost counters Claude Code restored from the session's earlier process, so its first
   * turn is priced from its own usage instead (`ownCost`).
   */
  private lastTotalCost = 0;
  private costBaseKnown = true;
  /** Set by interrupt(); the turn's result is then recorded as interrupted, not as an error. */
  private interrupting = false;
  /** Main model (from the init message) and the input size of the turn's last main-loop model call. */
  private model: string | null = null;
  private lastCallInput: number | null = null;
  /** When the next main-loop request started (delivery, then each tool result), and the last call's start. */
  private requestAt: number | null = null;
  private lastCallAt: number | null = null;
  private turnTtl: number | null = null;
  /** The record's model or effort changed while the process was alive; apply before the next turn. */
  private settingsChanged = false;
  /** The turn's assistant texts (main loop only), each with whether a tool call came before it. */
  private turnTexts: (TurnText & { fromHook?: true })[] = [];
  private afterTool = false;
  /** The Stop hook sent the turn's visual errors back: texts from this index on are the corrections. */
  private correctionFrom: number | null = null;
  private checkedAsks: VisualAsk[] = [];

  constructor(
    public readonly rec: AgentRecord,
    private readonly hooks: RuntimeHooks,
    /** Close the process after this long without work; 0 keeps it alive. */
    private readonly idleMs = 0,
  ) {}

  get isBusy(): boolean {
    return this.busy;
  }

  /** The record's model or effort changed. A running turn finishes as it is; the next turn uses the new values. */
  updateSettings(): void {
    if (this.q) this.settingsChanged = true;
  }

  enqueue(message: QueuedMessage): void {
    this.rec.queue.push(message);
    this.changed();
    this.pump();
  }

  /** Deliver the next queued message if the agent is free. */
  pump(): void {
    if (this.busy || this.stopping || this.hibernating || !this.rec.queue.some((m) => !isHeld(this.rec, m))) return;
    this.clearIdleTimer();
    const next = this.takeNext();
    next.uuid = randomUUID();
    this.busy = true;
    this.interrupting = false;
    this.lastCallInput = null;
    this.requestAt = Date.now();
    this.lastCallAt = null;
    this.turnTtl = null;
    this.turnTexts = [];
    this.afterTool = false;
    this.correctionFrom = null;
    this.checkedAsks = [];
    this.rec.current = next;
    this.rec.turnStartedAt = new Date().toISOString();
    this.rec.status = 'running';
    this.rec.lastError = null;
    this.changed();
    let content: SDKUserMessage['message']['content'];
    try {
      content = this.hooks.content(this.rec, next);
    } catch (err) {
      this.hooks.onDeliver(this.rec, next, next.text);
      this.failTurn(err);
      return;
    }
    this.hooks.onDeliver(this.rec, next, content);
    try {
      this.ensureStarted();
    } catch (err) {
      this.failTurn(err);
      return;
    }
    const input = this.input!;
    const send = () =>
      input.push({
        type: 'user',
        message: { role: 'user', content },
        parent_tool_use_id: null,
        uuid: next.uuid as `${string}-${string}-${string}-${string}-${string}`,
      });
    if (this.settingsChanged && this.q) {
      this.settingsChanged = false;
      void this.applySettings(this.q).then(send);
    } else {
      send();
    }
  }

  /** Switch a live process to the record's model and effort. Failures are logged; the turn goes ahead. */
  private async applySettings(q: Query): Promise<void> {
    const { model, effort } = this.hooks.runSettings(this.rec);
    try {
      await q.setModel(model);
      await q.applyFlagSettings({ effortLevel: effort ?? null });
    } catch (err) {
      process.stderr.write(`[${this.rec.id}] could not switch model or effort: ${err instanceof Error ? err.message : String(err)}
`);
    }
  }

  /** Cancel the current turn only. The queue and the process stay; the next queued message follows. */
  async interrupt(): Promise<boolean> {
    if (!this.busy || !this.q) return false;
    this.interrupting = true;
    try {
      await this.q.interrupt();
    } catch {
      // the turn may have just ended
    }
    return true;
  }

  /** Remove a message that is still waiting in the queue. */
  removeQueued(messageId: string): boolean {
    const index = this.rec.queue.findIndex((m) => m.id === messageId);
    if (index < 0) return false;
    this.rec.queue.splice(index, 1);
    this.changed();
    return true;
  }

  /** Stop the agent process. The queue is cleared; the next message resumes the session. */
  async stop(): Promise<QueuedMessage | null> {
    const handled = this.rec.current;
    this.rec.queue = [];
    if (!this.q) {
      this.rec.status = 'stopped';
      this.changed();
      return null;
    }
    this.stopping = true;
    try {
      await this.q.interrupt();
    } catch {
      // the process may already be gone
    }
    this.input?.close();
    this.q.close();
    return handled;
  }

  /** Close the process without changing the record (used on manager shutdown). */
  dispose(): void {
    this.clearIdleTimer();
    this.stopping = true;
    this.input?.close();
    this.q?.close();
  }

  /** Close an idle process; the record stays as it is and the next message resumes the session. */
  release(): void {
    this.clearIdleTimer();
    if (this.busy || !this.q) return;
    this.hibernating = true;
    this.input?.close();
    this.q.close();
  }

  private scheduleIdleClose(): void {
    this.clearIdleTimer();
    if (!this.idleMs || !this.q) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      this.release();
    }, this.idleMs);
    this.idleTimer.unref();
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  /** Combine consecutive manager notifications into one message so a busy orchestrator wakes once. */
  private takeNext(): QueuedMessage {
    // While notifications are paused, the first entry that isn't one goes ahead of them.
    if (this.rec.notificationsPaused) {
      const index = this.rec.queue.findIndex((m) => !isHeld(this.rec, m));
      return this.rec.queue.splice(index, 1)[0];
    }
    const first = this.rec.queue.shift()!;
    if (first.source !== 'manager') return first;
    const batch = [first];
    while (this.rec.queue[0]?.source === 'manager') batch.push(this.rec.queue.shift()!);
    if (batch.length === 1) return first;
    return { ...first, text: batch.map((m) => m.text).join('\n\n'), notify: false };
  }

  private ensureStarted(): void {
    if (this.q) return;
    this.input = new InputChannel();
    this.lastTotalCost = 0;
    this.settingsChanged = false; // the options carry the current values
    const options = this.hooks.buildOptions(this.rec);
    if (this.hooks.checkVisuals) {
      options.hooks = { ...options.hooks, Stop: [...(options.hooks?.Stop ?? []), { hooks: [this.onStop] }] };
    }
    this.costBaseKnown = !options.resume;
    this.q = query({ prompt: this.input, options });
    this.hooks.onStarted(this.rec, this.q);
    void this.consume(this.q);
  }

  private async consume(q: Query): Promise<void> {
    let error: unknown = null;
    try {
      for await (const message of q) {
        if (message.type === 'system' && message.subtype === 'init' && this.rec.sessionId !== message.session_id) {
          this.rec.sessionId = message.session_id;
          this.changed();
        }
        if (message.type === 'system' && message.subtype === 'init') {
          this.model = message.model;
          this.reportActive(message.model, 'effort' in message ? (message.effort ?? null) : undefined);
        }
        if (message.type === 'user' && message.parent_tool_use_id === null) this.requestAt = Date.now();
        if (message.type === 'assistant' && message.parent_tool_use_id === null) {
          if (message.message.usage) {
            this.lastCallInput = inputTokens(message.message.usage);
            this.turnTtl = cacheTtl(message.message.usage) ?? this.turnTtl;
          }
          this.lastCallAt = this.requestAt;
          if (message.message.model) this.reportActive(message.message.model, undefined);
          this.collectTexts(message.message.content);
        }
        this.hooks.onMessage(this.rec, message);
        if (message.type === 'result') this.finishTurn(message);
      }
    } catch (err) {
      error = err;
    }
    this.onExit(error);
  }

  /** The text blocks of a main-loop assistant message, for the Stop hook and the recorded reply. */
  private collectTexts(content: unknown): void {
    if (!Array.isArray(content)) return;
    for (const block of content as { type?: string; text?: unknown }[]) {
      if (block.type === 'tool_use') this.afterTool = true;
      const text = block.text;
      if (block.type !== 'text' || typeof text !== 'string' || !text.trim()) continue;
      // The hook may have added this text from its input before the stream delivered it (its input joins the
      // message's text blocks, so a block may be part of it).
      if (this.turnTexts.some((t) => t.fromHook && t.text.includes(text))) continue;
      this.turnTexts.push({ text, afterTool: this.afterTool });
      this.afterTool = false;
    }
  }

  /**
   * The Stop hook checks the turn's visual and HTML blocks. Errors go back as the reason, and the agent answers with
   * only the corrected blocks in the same turn (one `result`). A stop after that (`stop_hook_active`) is let through.
   */
  private readonly onStop: HookCallback = async (input) => {
    if (input.hook_event_name !== 'Stop' || !this.hooks.checkVisuals || !this.rec.current) return {};
    // The stream may not have delivered the last message yet; the hook's input has its text.
    const last = input.last_assistant_message?.trim() ? input.last_assistant_message : null;
    if (last && !this.turnTexts.some((t) => t.text === last)) this.turnTexts.push({ text: last, afterTool: this.afterTool, fromHook: true });
    const texts = this.turnTexts.map((t) => t.text);
    if (!texts.some((t) => findVisualBlocks(t).length)) return {};
    let reason: string | null = null;
    const handled = this.rec.current;
    this.checkedAsks = [];
    try {
      const checked = await this.hooks.checkVisuals(this.rec, texts, this.corrections());
      if (this.rec.current !== handled) return {};
      reason = checked.reason;
      this.checkedAsks = checked.asks;
    } catch (err) {
      process.stderr.write(`[${this.rec.id}] visual check failed: ${err instanceof Error ? err.message : String(err)}\n`);
    }
    if (!reason || input.stop_hook_active) return {};
    this.correctionFrom = this.turnTexts.length;
    return { decision: 'block', reason };
  };

  private corrections(): ReadonlySet<number> {
    const from = this.correctionFrom ?? this.turnTexts.length;
    return new Set(this.turnTexts.slice(from).map((_, i) => from + i));
  }

  /**
   * The turn's reply as recorded: `result.result` is the last assistant text, which after a correction is only the
   * fixed blocks. Then it is the main message (the last text before the correction) with those blocks put in.
   */
  private recordedText(result: string): string {
    const from = this.correctionFrom;
    if (from === null || from === 0) return result;
    const resolved = resolveTurn(this.turnTexts, this.corrections()).texts;
    return resolved[from - 1] ?? result;
  }

  /** Record what the process says it runs on. `effort` undefined = not reported. */
  private reportActive(model: string, effort: EffortLevel | null | undefined): void {
    let changed = false;
    if (model && model !== '<synthetic>' && this.rec.activeModel !== model) {
      this.rec.activeModel = model;
      changed = true;
    }
    if (effort !== undefined && (effort === null || EFFORT_LEVELS.includes(effort)) && this.rec.activeEffort !== effort) {
      this.rec.activeEffort = effort;
      changed = true;
    }
    if (changed) this.changed();
  }

  private finishTurn(result: SDKResultMessage): void {
    const interrupted = this.interrupting;
    this.interrupting = false;
    const isError = !interrupted && (result.is_error || result.subtype !== 'success');
    const text = interrupted
      ? 'Interrupted by the user.'
      : result.subtype === 'success'
        ? this.recordedText(result.result)
        : `Turn ended with ${result.subtype}${'errors' in result && result.errors?.length ? `: ${result.errors.join('; ')}` : ''}`;
    const total = result.total_cost_usd ?? this.lastTotalCost;
    const turnCost = this.costBaseKnown ? Math.max(0, total - this.lastTotalCost) : ownCost(result);
    this.costBaseKnown = true;
    this.rec.costUsd += turnCost;
    this.lastTotalCost = total;
    this.rec.context = this.contextUsage(result) ?? this.rec.context;
    if (this.lastCallAt !== null) {
      const ttlSeconds = this.turnTtl ?? this.rec.cache?.ttlSeconds ?? 300;
      this.rec.cache = { at: new Date(this.lastCallAt).toISOString(), ttlSeconds };
    }
    const reply: Reply = { text, at: new Date().toISOString(), isError, costUsd: turnCost };
    if (interrupted) reply.interrupted = true;
    if (typeof result.duration_ms === 'number') reply.durationMs = result.duration_ms;
    this.endTurn(reply, isError ? 'error' : 'idle');
    this.pump();
    if (!this.busy) this.scheduleIdleClose();
  }

  /**
   * Context in use after this turn. The result's `usage` adds up every model call of the turn, so it
   * overcounts once tools ran; the input of the last main-loop call is what is actually in the window.
   */
  private contextUsage(result: SDKResultMessage): ContextUsage | null {
    const entries = Object.entries(result.modelUsage ?? {});
    const size = (u: (typeof entries)[number][1]) => u.inputTokens + u.cacheReadInputTokens + u.cacheCreationInputTokens;
    const main =
      entries.find(([key]) => key === this.model) ??
      entries.find(([key]) => !!this.model && (key.startsWith(this.model) || this.model.startsWith(key))) ??
      entries.sort((a, b) => size(b[1]) - size(a[1]))[0];
    const windowTokens = main?.[1].contextWindow;
    if (!windowTokens) return null;
    return { usedTokens: this.lastCallInput ?? inputTokens(result.usage), windowTokens };
  }

  private failTurn(err: unknown): void {
    const message = err instanceof Error ? err.message : String(err);
    this.endTurn({ text: `Agent failed: ${message}`, at: new Date().toISOString(), isError: true }, 'error');
  }

  private endTurn(reply: Reply, status: 'idle' | 'error' | 'stopped'): void {
    const handled = this.rec.current;
    if (reply.durationMs === undefined && this.rec.turnStartedAt) {
      reply.durationMs = Date.now() - Date.parse(this.rec.turnStartedAt);
    }
    this.rec.current = null;
    this.rec.turnStartedAt = null;
    this.busy = false;
    this.rec.status = status;
    this.rec.lastError = reply.isError ? reply.text : null;
    this.rec.lastActivityAt = reply.at;
    this.rec.replies.push(reply);
    if (this.rec.replies.length > MAX_REPLIES) this.rec.replies.splice(0, this.rec.replies.length - MAX_REPLIES);
    const asks = reply.isError || reply.interrupted ? [] : this.checkedAsks;
    this.checkedAsks = [];
    if (handled) this.hooks.onTurnEnd(this.rec, handled, reply, asks);
    this.changed();
  }

  private onExit(error: unknown): void {
    const wasStopping = this.stopping;
    const wasHibernating = this.hibernating;
    this.q = null;
    this.input = null;
    this.stopping = false;
    this.hibernating = false;
    this.clearIdleTimer();
    if (wasHibernating && !this.busy) {
      this.pump(); // a message may have been queued while the process was closing
      return;
    }
    if (this.busy) {
      if (wasStopping) {
        this.endTurn({ text: 'Stopped before the turn finished.', at: new Date().toISOString(), isError: true }, 'stopped');
      } else {
        this.failTurn(error ?? new Error('Agent process exited during a turn'));
      }
    } else if (wasStopping) {
      this.rec.status = 'stopped';
      this.changed();
    } else if (error) {
      this.rec.status = 'error';
      this.rec.lastError = error instanceof Error ? error.message : String(error);
      this.changed();
    }
    // Queued messages stay queued after a crash; the next enqueue restarts the process.
  }

  private changed(): void {
    this.rec.updatedAt = new Date().toISOString();
    this.hooks.onChange(this.rec);
  }
}
