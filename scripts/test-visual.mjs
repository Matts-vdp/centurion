import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { parseVisual } = await import('../src/visual.ts');
const { blockId, findVisualBlocks, resolveTurn } = await import('../src/visualblocks.ts');
const { checkReplyVisuals } = await import('../src/display.ts');

const strict = (m) => parseVisual(m).errors.map((e) => e.message);
const lenient = (m) => parseVisual(m, { lenient: true });
const fence = (id, body) => `\`\`\`visual${id ? ` id=${id}` : ''}\n${body}\n\`\`\``;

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

const manager = (guide) => {
  const rec = { id: 'a', name: 'chat', cwd: dir, parentId: null, sessionId: 's1' };
  const guideSent = new Map(guide ? [['a', { session: 's1', parts: new Set(['writing']) }]] : []);
  return { get: () => rec, childrenOf: () => [], guideSent };
};

test('a turn without visual blocks, or with correct ones, passes', async () => {
  assert.equal(await checkReplyVisuals(manager(true), 'a', ['Just text.', '```ts\nx\n```']), null);
  const ok = fence('code', '<Code file="src/a.ts" line="2" mark="2">\ntwo\nthree\n</Code>');
  assert.equal(await checkReplyVisuals(manager(true), 'a', [`Text\n${ok}`]), null);
});

test('errors name the block, its lines and the way to fix it', async () => {
  const reason = await checkReplyVisuals(manager(false), 'a', [`A\n${fence('flow', '<Card title="A">\n  <Card titel="B" />\n</Card>')}`, fence(null, '<Card title="C" link="file:src/missing.ts" />')]);
  assert.match(reason, /```visual id=flow:\n- line 2: <Card> has no attribute titel/);
  assert.match(reason, /visual 2 \(it has no id: write its fix as ```visual id=2\):\n- line 1: file:src\/missing\.ts: no such file/);
  assert.match(reason, /Reply with only the corrected blocks, each with the same id, and no other text/);
  assert.match(reason, /call it first/, 'visual_guide was not called');
  const withGuide = await checkReplyVisuals(manager(true), 'a', [fence('f', '<Card titel="B" />')]);
  assert.doesNotMatch(withGuide, /visual_guide/);
});

test('code excerpts are compared with their file, and ids must differ', async () => {
  const reason = await checkReplyVisuals(manager(true), 'a', [fence('c', '<Code file="src/a.ts" line="1">\none\nTWO\n</Code>')]);
  assert.match(reason, /doesn't match src\/a\.ts at line 2/);
  const twice = await checkReplyVisuals(manager(true), 'a', [fence('d', '<Card title="A" />'), fence('d', '<Card title="B" />')]);
  assert.match(twice, /id "d" is used by more than one visual/);
});
