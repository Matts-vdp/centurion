#!/usr/bin/env node
// Runs the guide evals (docs/mockups/guide-evals/README.md) against a running test manager: one chat per task,
// waits for each to finish, then saves its page, the standalone export, the reply and a results.json.
//
//   node scripts/guide-eval.mjs --url http://127.0.0.1:4400 --token <token> --out docs/mockups/guide-evals/baseline
//     [--model opus] [--effort medium] [--only id,id] [--parallel 4] [--tasks <file>] [--timeout-min 30]

import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]?.startsWith('--') || all[i + 1] === undefined ? 'true' : all[i + 1]]] : acc), []),
);
const url = (args.url ?? '').replace(/\/$/, '');
const token = args.token;
const out = args.out;
if (!url || !token || !out) {
  console.error('Usage: node scripts/guide-eval.mjs --url <manager url> --token <token> --out <folder> [--model m] [--effort e] [--only ids] [--parallel n]');
  process.exit(2);
}
const tasksFile = args.tasks ?? 'docs/mockups/guide-evals/tasks.json';
const parallel = Number(args.parallel ?? 4);
const timeoutMs = Number(args['timeout-min'] ?? 30) * 60_000;
const only = args.only ? new Set(args.only.split(',')) : null;

const { tasks: allTasks } = JSON.parse(await readFile(tasksFile, 'utf8'));
const tasks = allTasks.filter((t) => !only || only.has(t.id));
await mkdir(out, { recursive: true });

async function api(method, p, body, raw = false) {
  const res = await fetch(url + p, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${p}: ${res.status} ${await res.text()}`);
  return raw ? res.text() : res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (id, msg) => console.log(`${new Date().toISOString().slice(11, 19)} ${id.padEnd(18)} ${msg}`);

/** What a page is built from: counts of the kit's blocks, components and custom parts. */
function pageParts(html) {
  const count = (re) => (html.match(re) ?? []).length;
  // Custom HTML: the page's own class names (not the kit's c-/v- ones), a sign of hand-built figures and mockups.
  const body = html.replace(/<style[\s\S]*?<\/style>/gi, '');
  const own = new Set([...body.matchAll(/\bclass="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)).filter((c) => c && !/^(c|v)-/.test(c)));
  return {
    bytes: Buffer.byteLength(html),
    ownClasses: own.size,
    styleLines: (html.match(/<style[\s\S]*?<\/style>/gi) ?? []).join('').split('\n').length,
    cVisual: count(/<c-visual\b/g),
    mermaid: count(/<pre[^>]*class="[^"]*\bmermaid\b/g),
    svg: count(/<svg\b/g),
    script: count(/<script\b/g),
    table: count(/<table\b/g),
    dl: count(/<dl\b/g),
    cFacts: count(/\bc-facts\b/g),
    cRisks: count(/\bc-risks\b/g),
    cCompare: count(/\bc-compare\b/g),
    cAssume: count(/\bc-assume\b/g),
    cLede: count(/\bc-lede\b/g),
    cState: count(/\bc-state\b/g),
    ask: count(/<Ask\b/g),
    card: count(/<Card\b/g),
    steps: count(/<Steps\b/g),
    code: count(/<Code\b/g),
    inputs: count(/<(input|button|select)\b/g),
  };
}

/** Tool calls and fenced blocks from the transcript. */
function historyStats(history) {
  const tools = {};
  const fences = { visual: 0, html: 0, mermaid: 0 };
  let assistantMessages = 0;
  for (const m of history) {
    const msg = m.message ?? m;
    if ((m.type ?? msg.role) !== 'assistant') continue;
    assistantMessages++;
    for (const b of Array.isArray(msg.content) ? msg.content : []) {
      if (b.type === 'tool_use') tools[b.name] = (tools[b.name] ?? 0) + 1;
      if (b.type === 'text') for (const k of Object.keys(fences)) fences[k] += (b.text.match(new RegExp('^```' + k + '\\b', 'gm')) ?? []).length;
    }
  }
  return { assistantMessages, tools, fences };
}

async function run(task) {
  const started = Date.now();
  const result = { id: task.id, target: task.target };
  try {
    const agent = await api('POST', '/api/agents', { name: `eval ${task.id}` });
    result.agentId = agent.id;
    result.cwd = agent.cwd;
    if (args.model || args.effort) await api('POST', `/api/agents/${agent.id}/model`, { ...(args.model ? { model: args.model } : {}), ...(args.effort ? { effort: args.effort } : {}) });
    await api('POST', `/api/agents/${agent.id}/messages`, { text: task.prompt });
    log(task.id, `started ${agent.id}`);

    let rec;
    for (;;) {
      await sleep(5000);
      rec = await api('GET', `/api/agents/${agent.id}`);
      const busy = rec.status === 'running' || rec.current || rec.queue.length;
      if (!busy && rec.replies.length) break;
      if (rec.status === 'error') break;
      if (Date.now() - started > timeoutMs) throw new Error('timed out (a permission prompt waiting in the UI?)');
    }
    const reply = rec.replies.at(-1);
    result.status = rec.status;
    result.error = rec.lastError ?? (reply?.isError ? reply.text : null);
    result.model = rec.model ?? null;
    result.effort = rec.effort ?? null;
    result.costUsd = Number(rec.costUsd.toFixed(4));
    result.durationS = Math.round((Date.now() - started) / 1000);
    result.contextTokens = rec.context?.usedTokens ?? null;
    if (reply) await writeFile(path.join(out, `${task.id}.reply.md`), reply.text);

    const history = await api('GET', `/api/agents/${agent.id}/history`).catch(() => []);
    Object.assign(result, historyStats(history));

    if (task.target === 'page') {
      const pagePath = path.join(rec.cwd, '.centurion', 'pages', `${task.id}.html`);
      const exists = await stat(pagePath).then(() => true, () => false);
      if (!exists) result.page = null;
      else {
        const html = await readFile(pagePath, 'utf8');
        await writeFile(path.join(out, `${task.id}.html`), html);
        result.page = pageParts(html);
        const q = `?path=${encodeURIComponent(pagePath)}`;
        const exported = await api('GET', `/api/agents/${agent.id}/page/export${q}`, null, true).catch((e) => (result.exportError = String(e), null));
        if (exported) await writeFile(path.join(out, `${task.id}.export.html`), exported);
      }
    }
    log(task.id, `${result.status} in ${result.durationS}s, $${result.costUsd}${result.error ? ` (${result.error})` : ''}`);
  } catch (e) {
    result.error = String(e?.message ?? e);
    result.durationS = Math.round((Date.now() - started) / 1000);
    log(task.id, `failed: ${result.error}`);
  }
  return result;
}

const results = [];
const queue = [...tasks];
await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, async () => {
  for (let t = queue.shift(); t; t = queue.shift()) results.push(await run(t));
}));
results.sort((a, b) => tasks.findIndex((t) => t.id === a.id) - tasks.findIndex((t) => t.id === b.id));

const file = path.join(out, 'results.json');
const earlier = await readFile(file, 'utf8').then(JSON.parse, () => ({ results: [] }));
const merged = [...earlier.results.filter((r) => !results.some((n) => n.id === r.id)), ...results];
await writeFile(file, JSON.stringify({ ranAt: new Date().toISOString(), model: args.model ?? null, effort: args.effort ?? null, results: merged }, null, 2) + '\n');
const cost = results.reduce((s, r) => s + (r.costUsd ?? 0), 0);
console.log(`\n${results.filter((r) => !r.error).length}/${results.length} done, $${cost.toFixed(2)} total. Results in ${file}`);
