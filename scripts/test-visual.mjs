import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { parseVisual } = await import('../src/visual.ts');
const { blockId, findVisualBlocks, resolveTurn } = await import('../src/visualblocks.ts');
const { checkReplyVisuals } = await import('../src/display.ts');
const { MAX_HTML_BLOCK_BYTES } = await import('../src/pagecheck-text.ts');
const { Manager } = await import('../src/manager.ts');
const { managerTools } = await import('../src/tools.ts');
const { routes } = await import('../src/server.ts');
const { formatAnswer } = await import('../src/answers.ts');
const { applyAnswers } = await import('../src/decisions.ts');
const { StateStore } = await import('../src/state.ts');

const strict = (m) => parseVisual(m).errors.map((e) => e.message);
const lenient = (m) => parseVisual(m, { lenient: true });
const fence = (id, body, kind = 'visual') => `\`\`\`${kind}${id ? ` id=${id}` : ''}\n${body}\n\`\`\``;

// ---------- the parser ----------

test('unknown attributes: an error when checking, dropped when drawing', () => {
  const m = '<Card title="A" colour="red" />';
  assert.match(strict(m)[0], /has no attribute colour/);
  const l = lenient(m);
  assert.deepEqual(l.errors, []);
  assert.equal(l.nodes[0].title, 'A');
});

test('long titles are cut with an ellipsis when drawing', () => {
  const title = 'x'.repeat(120);
  assert.match(strict(`<Card title="${title}" />`)[0], /keep it under 80/);
  const l = lenient(`<Card title="${title}" />`);
  assert.deepEqual(l.errors, []);
  assert.equal(l.nodes[0].title.length, 80);
  assert.ok(l.nodes[0].title.endsWith('…'));
});

test('a tag left open closes at the end of its parent', () => {
  const m = '<Row>\n  <Card title="A">\n    <Card title="B" />\n</Row>\n<Card title="C" />';
  assert.match(strict(m).join(' '), /closes <Card>/);
  const l = lenient(m);
  assert.deepEqual(l.errors, []);
  assert.equal(l.nodes.length, 2);
  assert.equal(l.nodes[0].type, 'row');
  assert.equal(l.nodes[0].children[0].children[0].title, 'B');
  assert.equal(l.nodes[1].title, 'C');
  // At the end of the markup too.
  assert.deepEqual(lenient('<Column>\n  <Card title="A" />').errors, []);
});

test('an unknown element draws as a plain card with its text, and still counts as broken', () => {
  const l = lenient('<Row>\n  <Note title="Careful">The cache is per process</Note>\n  <Callout>Two</Callout>\n</Row>');
  assert.equal(l.errors.length, 2);
  const [a, b] = l.nodes[0].children;
  assert.deepEqual([a.type, a.title, a.text], ['card', 'Careful', 'The cache is per process']);
  assert.deepEqual([b.type, b.title, b.text], ['card', 'Callout', 'Two']);
  assert.match(strict('<Note title="x" />')[0], /is not an element/);
});

test('small flaws vanish when drawing, dropped content does not', () => {
  const flaws = lenient('<Card title="A" icon="no-such" tone="pink" link="nowhere" badge="a very long badge that goes on" />');
  assert.deepEqual(flaws.errors, []);
  assert.equal(flaws.nodes[0].icon, undefined);
  assert.equal(flaws.nodes[0].tone, undefined);
  assert.equal(flaws.nodes[0].link, undefined);
  assert.match(lenient('<Row>loose text<Card title="A" /></Row>').errors[0].message, /sits directly in <Row>/);
  assert.match(lenient('<Tree><Card title="A" /></Tree>').errors[0].message, /holds <Item>s/);
});

test('strict mode is unchanged for correct markup', () => {
  const m = '<Column arrows>\n  <Card title="A" />\n  <Card title="B" arrow="then" />\n</Column>';
  assert.deepEqual(parseVisual(m), parseVisual(m, { lenient: true }));
  assert.deepEqual(parseVisual(m).errors, []);
});

// ---------- State and Assumes ----------

test('State on its own: the word is optional, the state is not', () => {
  const m = '<Row><State state="running">Building</State><State state="waiting" /></Row><State state="failed" />';
  assert.deepEqual(strict(m), []);
  const [row, last] = parseVisual(m).nodes;
  assert.deepEqual(row.children.map((n) => [n.type, n.state, n.word]), [['state', 'running', 'Building'], ['state', 'waiting', 'Needs you']]);
  assert.equal(last.word, 'Failed');
  assert.match(strict('<State>Done</State>')[0], /needs state="…": running, done, waiting, failed/);
  assert.match(strict('<State state="blocked" />')[0], /needs state=/);
  assert.match(strict('<State state="constructor">x</State>')[0], /needs state=/);
  assert.match(strict('<State state="done">' + 'x'.repeat(41) + '</State>')[0], /keep it under 40/);
  assert.match(strict('<State state="done" tone="ok" />')[0], /has no attribute tone/);
  assert.match(strict('<State state="done"><Card title="x" /></State>')[0], /holds its word only/);
  // Drawing: a wrong state keeps its word without a colour; with nothing to say it is left out.
  const l = lenient('<State state="blocked">Held</State><State />');
  assert.deepEqual(l.errors, []);
  assert.deepEqual(l.nodes.map((n) => [n.state, n.word]), [[undefined, 'Held']]);
});

test('State in running text stays where it was written; apart from text it is a part of its own', () => {
  const card = parseVisual('<Card title="API">The check is <State state="failed">red</State>, the build\n  <State state="done" />.</Card>');
  assert.deepEqual(card.errors, []);
  const [node] = card.nodes;
  assert.equal(node.text, 'The check is red, the build Done.');
  assert.deepEqual(node.rich.map((p) => (typeof p === 'string' ? p : [p.state, p.word])),
    ['The check is ', ['failed', 'red'], ', the build ', ['done', 'Done'], '.']);
  assert.deepEqual(node.children, []);

  // Two in a row keep a space between them.
  assert.equal(parseVisual('<Card title="x">Both: <State state="done" /> <State state="failed" /></Card>').nodes[0].text, 'Both: Done Failed');

  // No text beside it: a part of the card, also after a nested card.
  const apart = parseVisual('<Card title="x">Body.<Card title="Sub" /><State state="done" /></Card>').nodes[0];
  assert.equal(apart.text, 'Body.');
  assert.equal(apart.rich, undefined);
  assert.deepEqual(apart.children.map((c) => c.type), ['card', 'state']);
  assert.deepEqual(parseVisual('<Card title="x"><State state="done" /></Card>').nodes[0].children.map((c) => c.type), ['state']);

  const m = [
    '<Tree><Item title="T1">Tests <State state="done">green</State></Item><Item title="T2"><State state="running" /></Item></Tree>',
    '<Card title="x"><More>The run is <State state="failed" />.<Code>a</Code></More></Card>',
    '<Ask key="q" title="Which?"><Choice key="a" title="A">Now <State state="running" /></Choice><Choice key="b" title="B"><State state="done" /></Choice></Ask>',
  ].join('\n');
  const parsed = parseVisual(m);
  assert.deepEqual([...parsed.errors, ...parsed.warnings], []);
  const [tree, more, ask] = parsed.nodes;
  assert.deepEqual(tree.children.map((i) => i.text), ['Tests green', 'Running']);
  assert.deepEqual(more.more.parts.map((p) => p.type), ['text', 'code']);
  assert.equal(more.more.parts[0].text, 'The run is Failed.');
  assert.equal(ask.children[0].text, 'Now Running');
  assert.deepEqual(ask.children[1].children.map((c) => c.type), ['state']);

  // The text limit counts the words of its States.
  const long = '<Card title="x">' + 'y'.repeat(298) + ' <State state="done" /></Card>';
  assert.match(strict(long)[0], /keep it under 300/);
  assert.equal(lenient(long).nodes[0].rich, undefined);
  // Where only Items go, and in a caption, it is refused.
  assert.match(strict('<Tree><State state="done" /></Tree>')[0], /can't go in a <Tree>/);
  assert.match(strict('<Steps><Step>A <State state="done" /></Step><Card step="1" title="x" /></Steps>')[0], /holds its caption's text only/);
  // It steps like other parts.
  assert.deepEqual(strict('<Steps><Step>a</Step><State step="1" state="done" /></Steps>'), []);
});

test('Assumes holds one-line Assume elements', () => {
  const m = '<Assumes>\n  <Assume>One `API` process.</Assume>\n  <Assume>Retries are <State state="done">off</State>.</Assume>\n</Assumes>';
  const parsed = parseVisual(m);
  assert.deepEqual([...parsed.errors, ...parsed.warnings], []);
  const [node] = parsed.nodes;
  assert.equal(node.type, 'assumes');
  assert.deepEqual(node.items.map((i) => i.text), ['One `API` process.', 'Retries are off.']);
  assert.equal(node.items[0].rich, undefined);
  assert.equal(node.items[1].rich[1].word, 'off');
  // In the same places as other blocks.
  assert.deepEqual(strict('<Card title="Verdict"><Assumes><Assume>x</Assume></Assumes></Card>'), []);
  assert.deepEqual(strict('<Row><Assumes><Assume>x</Assume></Assumes><State state="done" /></Row>'), []);

  assert.match(strict('<Assumes />')[0], /is empty/);
  assert.match(strict('<Assumes><Assume></Assume></Assumes>')[0], /<Assume> is empty/);
  assert.match(strict('<Assumes>One process.</Assumes>').join(' '), /put each assumption in an <Assume>/);
  assert.match(strict('<Assumes><Card title="x" /></Assumes>')[0], /holds <Assume> lines only/);
  assert.match(strict('<Assume>x</Assume>')[0], /goes directly inside <Assumes>/);
  assert.match(strict('<Card title="x"><Assume>x</Assume></Card>')[0], /goes directly inside <Assumes>/);
  assert.match(strict('<Assumes title="x"><Assume>y</Assume></Assumes>')[0], /takes no attributes/);
  assert.match(strict('<Assumes><Assume>' + 'x'.repeat(141) + '</Assume></Assumes>')[0], /keep it under 140/);
  const many = '<Assumes>' + '<Assume>x</Assume>'.repeat(8) + '</Assumes>';
  assert.match(strict(many)[0], /has 8 lines/);
  assert.equal(lenient(many).nodes[0].items.length, 8, 'drawn all the same');
  assert.deepEqual(lenient('<Assumes />').nodes, []);
});

// ---------- blocks in the reply ----------

test('ids from the info string', () => {
  assert.equal(blockId(' id=flow'), 'flow');
  assert.equal(blockId(' id="a-1"'), 'a-1');
  assert.equal(blockId(" title=x id='b.2'"), 'b.2');
  assert.equal(blockId(''), null);
  assert.equal(blockId(' id=<bad>'), null);
});

test('visual blocks are found like Markdown fences', () => {
  const text = [
    'Intro',
    '```visual id=a',
    '<Card title="A" />',
    '```',
    '````md',
    '```visual id=inside',
    '<Card title="no" />',
    '```',
    '````',
    '```ts',
    'const x = 1;',
    '```',
    '~~~visual',
    '<Card title="B" />',
    '~~~',
    'Outro',
  ].join('\n');
  const blocks = findVisualBlocks(text);
  assert.deepEqual(blocks.map((b) => [b.id, b.source, b.line]), [['a', '<Card title="A" />', 2], [null, '<Card title="B" />', 13]]);
  assert.equal(text.slice(blocks[0].start, blocks[0].end), '```visual id=a\n<Card title="A" />\n```\n');
  // A fence left open runs to the end.
  assert.deepEqual(findVisualBlocks('x\n```visual id=c\n<Card title="C" />').map((b) => [b.id, b.source]), [['c', '<Card title="C" />']]);
});

test('HTML fences are found with visual fences and examples inside other fences stay literal', () => {
  const reply = ['````md', fence('example', '<p>Literal</p>', 'html'), '````',
    fence('first', '<Card title="First" />'), '~~~html id="drawing"', '<svg></svg>', '~~~',
    '```html', '<p>Still writing'].join('\r\n');
  const blocks = findVisualBlocks(reply);
  assert.deepEqual(blocks.map(({ kind, id, line }) => [kind, id, line]), [
    ['visual', 'first', 6], ['html', 'drawing', 9], ['html', null, 12],
  ]);
  assert.equal(reply.slice(blocks[1].start, blocks[1].end), '~~~html id="drawing"\r\n<svg></svg>\r\n~~~\r\n');
  assert.equal(blocks[2].source, '<p>Still writing');
});

test('an HTML correction replaces a mixed turn’s positional block and preserves a fence in its source', () => {
  const main = `${fence('first', '<Card title="First" />')}\n\n${fence(null, '<c-missing></c-missing>', 'html')}\n\nEnd.`;
  const source = ['<script>const example = "', '```', '";</script>', '<svg></svg>'].join('\n');
  const fix = ['````html id=2', source, '````'].join('\n');
  const result = resolveTurn([{ text: main }, { text: fix }]);
  assert.equal(result.texts[1], null);
  assert.equal(result.texts[0], `${fence('first', '<Card title="First" />')}\n\n${fix}\n\nEnd.`);
  assert.deepEqual(result.blocks.map(({ kind, key }) => [kind, key]), [['visual', 'first'], ['html', '2']]);
  assert.equal(findVisualBlocks(result.texts[0])[1].source, source);
});

test('a correction replaces the broken block in place and draws nothing itself', () => {
  const main = `Lead-in.\n\n${fence('flow', '<Card title="A" colour="x" />')}\n\nWhat it means.\n\n${fence('b', '<Card title="B" />')}\n`;
  const fix = `Here it is:\n\n${fence('flow', '<Card title="A" />')}`;
  const { texts, blocks } = resolveTurn([{ text: main }, { text: fix }]);
  assert.equal(texts[1], null, 'the correction is dropped, stray text included');
  assert.equal(texts[0], `Lead-in.\n\n${fence('flow', '<Card title="A" />')}\n\nWhat it means.\n\n${fence('b', '<Card title="B" />')}\n`);
  assert.deepEqual(blocks.map((b) => [b.key, b.source]), [['flow', '<Card title="A" />'], ['b', '<Card title="B" />']]);
});

test('a text after a tool call, or with a new block, is not a correction', () => {
  const main = fence('flow', '<Card title="A" />');
  const later = fence('flow', '<Card title="A2" />');
  const afterTool = resolveTurn([{ text: main }, { text: later, afterTool: true }]);
  assert.notEqual(afterTool.texts[1], null);
  assert.equal(afterTool.texts[1], '', 'a repeated id moves into the first place');
  assert.match(afterTool.texts[0], /A2/);
  const mixed = resolveTurn([{ text: main }, { text: `${later}\n${fence('new', '<Card title="N" />')}` }]);
  assert.notEqual(mixed.texts[1], null);
});

test('a block without an id is keyed by its position, so a fix can name it', () => {
  const main = `${fence('a', '<Card title="A" />')}\n\n${fence(null, '<Card titel="B" />')}\n`;
  const { texts, blocks } = resolveTurn([{ text: main }, { text: fence('2', '<Card title="B" />') }]);
  assert.deepEqual(blocks.map((b) => b.key), ['a', '2']);
  assert.equal(texts[1], null);
  assert.match(texts[0], /```visual id=2\n<Card title="B" \/>\n```/);
});

test('the manager names the corrections exactly: the recorded reply is the main message with the fixes in', () => {
  const first = `Before a tool.\n\n${fence('x', '<Card title="X" />')}`;
  const main = `The answer.\n\n${fence('y', '<Card title="Y" bad />')}\n\nDone.`;
  const fix = `Sorry, fixed:\n${fence('y', '<Card title="Y" />')}\n${fence('x', '<Card title="X2" />')}`;
  const { texts } = resolveTurn([{ text: first }, { text: main, afterTool: true }, { text: fix }], new Set([2]));
  assert.equal(texts[1], `The answer.\n\n${fence('y', '<Card title="Y" />')}\n\nDone.`);
  assert.match(texts[0], /X2/);
  assert.equal(texts[2], null);
});

// ---------- the Stop hook's check ----------

const dir = mkdtempSync(path.join(os.tmpdir(), 'centurion-visual-'));
mkdirSync(path.join(dir, 'src'));
writeFileSync(path.join(dir, 'src', 'a.ts'), 'one\ntwo\nthree\n');
test.after(() => rmSync(dir, { recursive: true, force: true }));

const manager = (guide, kind = 'orchestrator') => {
  const rec = { id: 'a', name: 'chat', kind, cwd: dir, parentId: null, sessionId: 's1' };
  const guideSent = new Map(guide ? [['a', { session: 's1', parts: new Set(['writing']) }]] : []);
  return { get: () => rec, childrenOf: () => [], guideSent };
};

test('a turn without visual blocks, or with correct ones, passes', async () => {
  assert.deepEqual(await checkReplyVisuals(manager(true), 'a', ['Just text.', '```ts\nx\n```']), { reason: null, asks: [] });
  const ok = fence('code', '<Code file="src/a.ts" line="2" mark="2">\ntwo\nthree\n</Code>');
  assert.deepEqual(await checkReplyVisuals(manager(true), 'a', [`Text\n${ok}`]), { reason: null, asks: [] });
});

test('HTML blocks use page text checks without page headings and measure the source in bytes', async () => {
  const html = '<svg viewBox="0 0 50 50"></svg>\n<script>document.body.dataset.ready = "yes"</script>\n<c-visual><Card title="Works" /></c-visual>';
  assert.deepEqual(await checkReplyVisuals(manager(true), 'a', [fence('explorer', html, 'html')]), { reason: null, asks: [] });
  const invalid = '<svg></svg>\n<style data-c-kit>svg { text-transform: uppercase }</style>\n<c-missing></c-missing>\n<c-visual><Card titel="Typo" /></c-visual>';
  const { reason } = await checkReplyVisuals(manager(true), 'a', [fence(null, invalid, 'html')]);
  assert.match(reason, /html 1 \(it has no id: write its fix as ```html id=1\)/);
  assert.match(reason, /line 2: text-transform: uppercase/);
  assert.match(reason, /line 3: <c-missing> is not a kit component/);
  assert.match(reason, /line 4: <Card> has no attribute titel/);
  const large = '<!--' + 'é'.repeat(MAX_HTML_BLOCK_BYTES / 2) + '-->';
  assert.match((await checkReplyVisuals(manager(true), 'a', [fence('large', large, 'html')])).reason, /line 1: An HTML block can be at most 64 KiB/);
});

test('the Stop hook finds HTML, accepts its correction and records it in place', async () => {
  const stateFile = path.join(dir, 'html-state.json');
  const m = new Manager({ stateFile, orchestratorFolder: dir, schedules: false, idleMinutes: 0 });
  try {
    const chat = m.createOrchestrator({ name: 'HTML test' });
    const runtime = m.runtimes.get(chat.id);
    runtime.pump = () => {};
    chat.current = { id: 'html-test', uuid: '5c1ae035-800c-4ac9-9c82-df40ae331c38', text: 'Draw', source: 'user', notify: false };
    const fixed = fence('drawing', '<svg viewBox="0 0 20 20"></svg>', 'html');
    const blocked = await runtime.onStop({ hook_event_name: 'Stop', stop_hook_active: false, last_assistant_message: `Look here.\n\n${fence('drawing', '<c-missing></c-missing>', 'html')}\n\nDone.` });
    assert.equal(blocked.decision, 'block');
    assert.match(blocked.reason, /html id=drawing:/);
    assert.deepEqual(await runtime.onStop({ hook_event_name: 'Stop', stop_hook_active: true, last_assistant_message: fixed }), {});
    runtime.finishTurn({ subtype: 'success', result: fixed, usage: {} });
    assert.equal(chat.replies.at(-1).text, `Look here.\n\n${fixed}\n\nDone.`);
  } finally {
    m.shutdown();
  }
});

test('errors name the block, its lines and the way to fix it', async () => {
  const { reason } = await checkReplyVisuals(manager(false), 'a', [`A\n${fence('flow', '<Card title="A">\n  <Card titel="B" />\n</Card>')}`, fence(null, '<Card title="C" link="file:src/missing.ts" />')]);
  assert.match(reason, /```visual id=flow:\n- line 2: <Card> has no attribute titel/);
  assert.match(reason, /visual 2 \(it has no id: write its fix as ```visual id=2\):\n- line 1: file:src\/missing\.ts: no such file/);
  assert.match(reason, /Reply with only the corrected blocks, each with the same id, and no other text/);
  assert.match(reason, /call it first/, 'visual_guide was not called');
  const { reason: withGuide } = await checkReplyVisuals(manager(true), 'a', [fence('f', '<Card titel="B" />')]);
  assert.doesNotMatch(withGuide, /visual_guide/);
});

test('code excerpts are compared with their file, and ids must differ', async () => {
  const { reason } = await checkReplyVisuals(manager(true), 'a', [fence('c', '<Code file="src/a.ts" line="1">\none\nTWO\n</Code>')]);
  assert.match(reason, /doesn't match src\/a\.ts at line 2/);
  const { reason: twice } = await checkReplyVisuals(manager(true), 'a', [fence('d', '<Card title="A" />'), fence('d', '<Card title="B" />')]);
  assert.match(twice, /id "d" is used by more than one visual/);
});

const ask = `<Ask key="where" title="Where should it run?" recommend="local">
  <Choice key="local" title="Locally">Easy to start.<Card title="No extra service" /></Choice>
  <Choice key="hosted" title="Hosted" />
</Ask>`;
const extraAsk = '<Ask key="checks" title="Which checks should run?" multiple><Choice key="lint" title="Lint" /><Choice key="types" title="Typecheck" /></Ask>';

test('Ask parses option keys, details and recommendation, and checks their structure', () => {
  const parsed = parseVisual(ask);
  assert.deepEqual(parsed.errors, []);
  const [q] = parsed.nodes;
  assert.deepEqual([q.type, q.key, q.recommend, q.multiple], ['ask', 'where', 'local', false]);
  assert.equal(q.children[0].text, 'Easy to start.');
  assert.equal(q.children[0].children[0].type, 'card');
  assert.equal(parseVisual(extraAsk).nodes[0].multiple, true);
  assert.match(strict(ask.replace('recommend="local"', 'recommend="unknown"')).join(), /recommend must name/);
  assert.match(strict(ask.replace('key="hosted"', 'key="local"')).join(), /Duplicate <Choice> key/);
  assert.match(strict(ask.replace('key="where"', '')).join(), /needs a short key/);
  assert.match(strict(ask.replace('title="Hosted"', '')).join(), /<Choice> needs a title/);
  assert.match(strict('<Choice key="a" title="A" />').join(), /directly inside <Ask>/);
  assert.match(strict('<Ask key="q" title="Empty" />').join(), /needs at least one <Choice>/);
  assert.match(strict(ask.replace('<Card title="No extra service" />', extraAsk)).join(), /cannot go inside a <Choice>/);
});

test('reply checks reject duplicate Ask keys and tell experts to use ask_user', async () => {
  const first = fence('where', ask);
  const duplicate = await checkReplyVisuals(manager(true), 'a', [first, fence('copy', ask)]);
  assert.match(duplicate.reason, /Duplicate <Ask> key "where" in this reply/);
  assert.deepEqual(duplicate.asks, []);
  const expert = await checkReplyVisuals(manager(true, 'expert'), 'a', [first]);
  assert.match(expert.reason, /id=where:\n- line 1: .*Use ask_user/);
  assert.deepEqual(expert.asks, []);
  assert.deepEqual(managerTools(manager(true, 'expert'), 'a', 'expert').map((t) => t.name), ['ask_user']);
  const badReference = fence('ref', ask.replace('<Card title="No extra service" />', '<Card title="Missing" link="file:missing.ts" />'));
  assert.match((await checkReplyVisuals(manager(true), 'a', [badReference])).reason, /missing\.ts: no such file/);
});

test('a successful turn opens one persisted question set from its checked reply and sends only its answers', async () => {
  const stateFile = path.join(dir, 'question-state.json');
  const manager = new Manager({ stateFile, orchestratorFolder: dir, schedules: false, idleMinutes: 0 });
  try {
    const chat = manager.createOrchestrator({ name: 'Tests' });
    const runtime = manager.runtimes.get(chat.id);
    runtime.pump = () => {}; // The saved assistant text stands in for an SDK turn.
    const handled = { id: 'msg-1', uuid: '3ac1b995-700c-4c85-97f2-54ec80276da1', text: 'Explain', source: 'user', notify: false };
    chat.current = handled;
    const events = [];
    manager.on('questions', (set) => events.push({ id: set.id, status: set.status }));
    const fixed = fence('where', ask);
    runtime.turnTexts = [{ text: fence('earlier', extraAsk) }];
    const blocked = await runtime.onStop({ hook_event_name: 'Stop', stop_hook_active: false, last_assistant_message: fixed.replace('recommend="local"', 'recommend="bad"') });
    assert.equal(blocked.decision, 'block');
    assert.deepEqual(manager.listQuestionSets(), []);
    const accepted = await runtime.onStop({ hook_event_name: 'Stop', stop_hook_active: true, last_assistant_message: fixed });
    assert.deepEqual(accepted, {});
    runtime.finishTurn({ subtype: 'success', result: fixed, usage: {} });
    const [set] = manager.listQuestionSets();
    assert.equal(manager.listQuestionSets().length, 1);
    assert.equal(set.promptUuid, handled.uuid);
    assert.deepEqual(set.questions.map((q) => [q.id, q.kind, q.answer]), [['checks', 'multi', undefined], ['where', 'single', undefined]]);
    assert.deepEqual(set.questions[1].options.map((o) => [o.key, o.suggested]), [['local', true], ['hosted', false]]);
    assert.deepEqual(events, [{ id: set.id, status: 'open' }]);
    manager.setAsideQuestions(chat.id);
    assert.equal(set.status, 'chat');
    assert.throws(() => manager.answerQuestions(set.id, [{ questionId: 'checks', choices: ['lint'] }, { questionId: 'unknown', text: 'invalid' }], []), /Unknown question/);
    assert.equal(set.questions[0].answer, undefined);
    manager.answerQuestions(set.id, [{ questionId: 'where', choices: ['hosted'], remarks: { hosted: 'Use staging', local: 'Ignore' } }], []);
    assert.equal(set.status, 'open');
    assert.equal(chat.queue.length, 1);
    assert.match(chat.queue[0].text, /where: Where should it run\?\n  Answer: Hosted \(choice key "hosted"\)/);
    assert.match(chat.queue[0].text, /Remark on Hosted: “Use staging”/);
    assert.deepEqual(set.questions[1].answer.remarks, { hosted: 'Use staging' });
    assert.doesNotMatch(chat.queue[0].text, /\bExplain\b|Ignore/);
    manager.answerQuestions(set.id, [{ questionId: 'checks', choices: ['lint', 'types'] }], []);
    assert.equal(set.status, 'answered');
    assert.deepEqual(events.map((e) => e.status), ['open', 'chat', 'open', 'answered']);
  } finally {
    manager.shutdown();
  }
  const { questionSets } = JSON.parse(readFileSync(stateFile, 'utf8'));
  assert.equal(questionSets[0].promptUuid, '3ac1b995-700c-4c85-97f2-54ec80276da1');
  assert.deepEqual(questionSets[0].questions[0].answer.choices, ['lint', 'types']);
});

test('question sets and page input format choices, Other and remarks the same way', async (t) => {
  const previousLocation = globalThis.location;
  globalThis.location = { search: '' };
  t.after(() => { globalThis.location = previousLocation; });
  const { formatPageInput, pageInputs, pendingAnswers } = await import('../ui/src/pageStore.ts');

  const q = { id: 'where', question: 'Where?', kind: 'multi', options: [{ key: 'local', label: 'Local' }] };
  const set = { id: 'set', title: 'Decision', questions: [q], resolved: [], status: 'open' };
  const answer = { choices: ['local'], other: ' Also\n staging ', remarks: { local: ' Use dev  first ', unselected: 'Ignored' } };
  const message = applyAnswers(set, [{ questionId: q.id, ...answer }], []);
  assert.deepEqual({ ...q.answer, at: undefined }, {
    choices: ['local'], other: 'Also\n staging', remarks: { local: 'Use dev  first' }, at: undefined,
  });
  const pageAnswer = { key: q.id, question: q.question, ...answer, choices: [{ key: 'local', title: 'Local' }] };
  const formatted = formatAnswer(q.id, q.question, pageAnswer);
  assert.equal(formatted, '- where: Where?\n  Answer: Local (choice key "local"); Other: “Also\n   staging”\n  Remark on Local: “Use dev  first”');
  assert.equal(message.split('\n').slice(1).join('\n'), formatted);
  const input = { path: 'test.html', notes: [], answers: [pageAnswer], sent: {} };
  assert.equal(formatPageInput(input, dir).split('\n').slice(2).join('\n'), formatted);
  const draft = { ...pageAnswer, other: 'Newer answer' };
  pageInputs.update('format-test', input.path, { ...input, answers: [draft] });
  pageInputs.clear('format-test', input.path, input);
  const afterSend = pageInputs.find('format-test', input.path);
  assert.deepEqual(pendingAnswers(afterSend), [draft]);
  assert.equal(afterSend.submitted[pageAnswer.key], JSON.stringify(pageAnswer));
  pageInputs.clear('format-test', input.path);
  const afterLeavingOut = pageInputs.find('format-test', input.path);
  assert.deepEqual(pendingAnswers(afterLeavingOut), []);
  assert.equal(afterLeavingOut.submitted[pageAnswer.key], JSON.stringify(pageAnswer));
  assert.match(applyAnswers(set, [{ questionId: q.id, choices: [], other: 'Staging' }], []), /^- where \(changed\): Where\?/m);
});

test('composer chips reflect changed Other and remarks, and ignore cleared choices', async (t) => {
  const previousLocation = globalThis.location;
  globalThis.location = { search: '' };
  t.after(() => { globalThis.location = previousLocation; });
  const { answerChip, inlineQuestionState } = await import('../ui/src/questionDrafts.ts');
  const q = { id: 'q', kind: 'multi', answer: { choices: ['a'], other: null, remarks: {} } };
  const set = { id: 'chip', title: 'Chip test', status: 'open', questions: [q], resolved: [] };
  const source = (draft) => ({ drafts: { q: { editing: true, ...draft } }, corrections: {} });
  assert.equal(answerChip(set, source({ choices: [], text: 'Hidden', other: false, remarks: { a: 'Hidden' } })), undefined);
  assert.equal(answerChip(set, source({ choices: ['a'], text: 'Hidden', other: false })), undefined);
  const changed = answerChip(set, source({ choices: ['a'], text: 'Extra', other: true, remarks: { a: 'New', b: 'Hidden' } }));
  assert.equal(changed.changed, 1);
  assert.deepEqual(changed.payload.answers, [{ questionId: 'q', choices: ['a'], other: 'Extra', remarks: { a: 'New' } }]);
  const onlyRemark = answerChip(set, source({ choices: ['a'], text: '', other: false, remarks: { a: 'New' } }));
  assert.equal(onlyRemark.changed, 1);

  const prior = { ...set, questions: [{ id: 'q', kind: 'single' }] };
  const accepted = { drafts: {}, corrections: {}, submitted: { before: prior, answers: changed.payload.answers } };
  assert.equal(inlineQuestionState(prior, accepted, 'q').mode, 'answered');
  assert.equal(inlineQuestionState({ ...prior, status: 'chat' }, accepted, 'q').mode, 'chat');
  const legacy = answerChip(prior, source({ choices: ['a'], text: 'Saved draft' }));
  assert.deepEqual(legacy.payload.answers, [{ questionId: 'q', choices: ['a'], text: 'Saved draft', remarks: {} }]);
});

test('existing question-set text answers load as Other with their original choices and time', () => {
  const file = path.join(dir, 'legacy-answers.json');
  const at = '2026-01-01T00:00:00.000Z';
  const questions = [
    { id: 'a', answer: { choices: [], text: 'Staging', at } },
    { id: 'b', answer: { choices: ['local'], text: '', remarks: { local: 'Use dev' }, at } },
    { id: 'c', answer: { choices: [], other: 'Hosted', remarks: {}, at } },
    { id: 'd' },
  ];
  writeFileSync(file, JSON.stringify({ version: 2, questionSets: [{ questions }] }));
  assert.deepEqual(new StateStore(file).load().questionSets[0].questions.map((q) => q.answer), [
    { choices: [], other: 'Staging', remarks: {}, at },
    { choices: ['local'], other: null, remarks: { local: 'Use dev' }, at },
    questions[2].answer,
    undefined,
  ]);
});

test('the messages route validates all sets before queuing one message and keeps partial sets open', () => {
  const stateFile = path.join(dir, 'composer-question-state.json');
  const manager = new Manager({ stateFile, orchestratorFolder: dir, schedules: false, idleMinutes: 0 });
  try {
    const chat = manager.createOrchestrator({ name: 'Composer' });
    const other = manager.createOrchestrator({ name: 'Other' });
    manager.runtimes.get(chat.id).pump = () => {};
    const send = (body) => routes.find((route) => route.method === 'POST' && route.path === '/api/agents/:id/messages')
      .handler({ manager, params: { id: chat.id }, body });
    const choice = { id: 'pick', question: 'A or B?', options: [{ label: 'A' }, { label: 'B' }] };
    const followUp = { id: 'why', question: 'Why?' };
    const partial = manager.askUser(chat.id, { title: 'Partial', questions: [choice, followUp] });
    const complete = manager.askUser(chat.id, {
      title: 'Complete', questions: [choice], resolved: [{ id: 'old', question: 'When?', answer: 'Tomorrow' }],
    });
    const aside = manager.askUser(chat.id, { title: 'Aside', questions: [choice] });
    const foreign = manager.askUser(other.id, { title: 'Foreign', questions: [choice] });
    const first = { setId: partial.id, answers: [{ questionId: 'pick', choices: ['A'] }] };
    const second = (answers) => ({ setId: complete.id, answers });
    for (const [input, error] of [
      [second([{ questionId: 'missing', text: 'Yes' }]), /Unknown question/],
      [second([{ questionId: 'pick', text: ' ' }]), /is empty/],
      [second([{ questionId: 'pick', choices: ['A', 'B'] }]), /takes one choice/],
      [second([{ questionId: 'pick', choices: ['A'], other: 'C' }]), /takes one choice/],
      [second([{ questionId: 'pick', other: true }]), /must be text or null/],
      [{ ...first, setId: foreign.id }, /belongs to another agent/],
      [first, /Duplicate question set/],
    ]) {
      assert.throws(() => send({ text: 'Hello', answers: [first, input] }), error);
      assert.equal(chat.queue.length, 0);
      assert.equal(partial.questions[0].answer, undefined);
      assert.equal(aside.status, 'open');
    }

    const context = 'Hello\n\nabout: Option A\n\n[Page example.html]';
    const message = send({ text: context, answers: [first, {
      ...second([{ questionId: 'pick', choices: ['B'], remarks: { B: 'x'.repeat(4001), A: 'Unselected' } }]), corrections: [{ questionId: 'old', text: 'Today' }],
    }] });
    assert.deepEqual(chat.queue, [message]);
    assert.ok(message.text.startsWith(`${context}\n\nAnswers to "Partial"`));
    assert.match(message.text, /Answers to "Complete"[\s\S]*Correction: Today/);
    assert.deepEqual([partial.status, complete.status, aside.status, foreign.status], ['open', 'answered', 'chat', 'open']);
    assert.equal(complete.resolved[0].correction.text, 'Today');
    assert.deepEqual(complete.questions[0].answer.remarks, { B: 'x'.repeat(4000) });

    const change = send({ text: '', answers: [{ setId: partial.id, answers: [{ questionId: 'pick', choices: ['B'] }] }] });
    assert.equal(chat.queue.length, 2);
    assert.match(change.text, /^Answers to "Partial"[\s\S]*pick \(changed\)/);
    assert.equal(partial.status, 'open');
    assert.equal(send({ text: 'Plain message' }).text, 'Plain message');
    assert.equal(partial.status, 'chat');
  } finally {
    manager.shutdown();
  }
});
