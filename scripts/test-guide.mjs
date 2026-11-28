import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { assembleGuide, fillComponents, guideReader, partsFor, patternFor, recipeSummary, GUIDE_PATTERNS } = await import('../src/guide.ts');
const { describeVisualElements, parseVisual, VISUAL_ELEMENTS } = await import('../src/visual.ts');
const { guideDir } = await import('../src/paths.ts');
const { checkPageText } = await import('../src/pagecheck-text.ts');

const read = guideReader([guideDir]);
const none = new Set();

test('the components reference lists every element and attribute of the parser', () => {
  const { elements } = describeVisualElements();
  for (const e of Object.values(VISUAL_ELEMENTS)) {
    assert.ok(elements.includes(`<${e.tag}>`), e.tag);
    for (const a of Object.keys(e.attrs)) assert.ok(elements.includes(`\`${a}\``), `${e.tag} ${a}`);
  }
  const filled = fillComponents(readFileSync(path.join(guideDir, 'components.md'), 'utf8'));
  assert.ok(!/\{\{\w+\}\}/.test(filled), 'every placeholder is filled');
  assert.ok(filled.includes('square-function'), 'the icons');
  for (const tag of ['State', 'Assumes', 'Assume']) assert.ok(filled.includes('**`<' + tag + '>`**'), tag);
  assert.match(filled, /running, done, waiting \(needs the user\) or failed/);
  assert.match(filled, /7 lines in Assumes/);
});

test('every visual example in the guide parses without errors or warnings', () => {
  const files = ['components.md', 'writing.md', ...readdirSync(path.join(guideDir, 'patterns')).map((f) => `patterns/${f}`)];
  let count = 0;
  for (const f of files) {
    const text = readFileSync(path.join(guideDir, f), 'utf8');
    for (const m of text.matchAll(/^```visual([^\n]*)\n([\s\S]*?)^```$/gm)) {
      assert.match(m[1], /^ id=[\w-]+$/, `${f}: every example has an id`);
      const parsed = parseVisual(m[2]);
      assert.deepEqual(parsed.errors, [], `${f}: ${m[2].slice(0, 60)}`);
      assert.deepEqual(parsed.warnings, [], `${f}: ${m[2].slice(0, 60)}`);
      count++;
    }
  }
  assert.ok(count >= 12, `found ${count} examples`);
});

test('every pattern has a reply part and a page part with forms that fit', async () => {
  for (const p of GUIDE_PATTERNS) {
    const text = await read(`patterns/${p}`);
    assert.match(text, /^## In a reply$/m, p);
    assert.match(text, /^## On a page$/m, p);
    const reply = patternFor(text, 'reply');
    const page = patternFor(text, 'page');
    assert.ok(reply.includes('## In a reply') && !reply.includes('## On a page'), p);
    assert.ok(page.includes('## On a page') && page.includes('### Forms that fit') && !page.includes('## In a reply'), p);
    assert.ok(reply.includes('## Opens with') && page.includes('## Opens with'), p);
    assert.doesNotMatch(page, /<!doctype html>/i, `${p}: the page frame lives in page.md`);
    assert.match(page, /<c-visual>/, p);
    assert.doesNotMatch(page, /<c-(decision|code|linked|steps)\b/, p);
    for (const m of page.matchAll(/^\s*<c-visual>([\s\S]*?)<\/c-visual>/gm)) {
      const parsed = parseVisual(m[1], { page: true });
      assert.deepEqual([...parsed.errors, ...parsed.warnings], [], p);
    }
  }
});

test('the guide names none of the removed kit classes, and its HTML examples pass the page check', () => {
  const files = ['writing.md', 'html.md', 'page.md', ...readdirSync(path.join(guideDir, 'patterns')).map((f) => `patterns/${f}`)];
  for (const f of files) {
    const text = readFileSync(path.join(guideDir, f), 'utf8');
    assert.doesNotMatch(text, /\bc-(facts|risks|compare|assume|lede|state)\b/, f);
    for (const m of text.matchAll(/^```html\n([\s\S]*?)^```$/gm)) {
      const removed = checkPageText(m[1], { inline: !/<!doctype html>/i.test(m[1]) }).filter((i) => /is gone|removed|legacy|not a kit component/i.test(i.message));
      assert.deepEqual(removed, [], `${f}: ${m[1].slice(0, 60)}`);
    }
  }
});

test('parts per target', () => {
  assert.deepEqual(partsFor({}), ['writing', 'components']);
  assert.deepEqual(partsFor({ html: true }), ['writing', 'components', 'html']);
  assert.deepEqual(partsFor({ target: 'page' }), ['writing', 'components', 'html', 'page']);
});

test('the shared parts go out once per conversation', async () => {
  const first = await assembleGuide({ task: 'compare two caches', pattern: 'decision' }, none, read);
  assert.deepEqual(first.sent, ['writing', 'components']);
  assert.match(first.text, /^For: compare two caches/);
  assert.ok(first.text.includes('# Writing an explanation'));
  assert.ok(first.text.includes('<Card>'), 'the generated element list');
  assert.ok(first.text.includes('## In a reply') && !first.text.includes('## On a page'));

  const sent = new Set(first.sent);
  const second = await assembleGuide({ task: 'a plan', pattern: 'plan' }, sent, read);
  assert.deepEqual(second.sent, []);
  assert.ok(!second.text.includes('# Writing an explanation'));
  assert.match(second.text, /The writing rules and the components are the ones from your earlier visual_guide call/);
  assert.ok(second.text.includes('# Plan'));

  const html = await assembleGuide({ task: 'a drawing', html: true }, sent, read);
  assert.deepEqual(html.sent, ['html']);
  assert.ok(html.text.includes('# Designing HTML') && !html.text.includes('# Writing an explanation'));
  assert.match(html.text, /An HTML block is levels 4 and 5 of choosing a form/);
  assert.match(html.text, /\*\*Never\*\* list still applies/);

  const full = await assembleGuide({ task: 'again', full: true }, sent, read);
  assert.deepEqual(full.sent, ['writing', 'components']);
  assert.ok(!/earlier visual_guide call/.test(full.text));
});

test('chats get inline questions and experts get the ask_user guidance', async () => {
  const req = { task: 'pick a cache', pattern: 'decision' };
  const chat = await assembleGuide(req, none, read);
  assert.match(chat.text, /Prefer inline `Ask`/);
  assert.match(chat.text, /<Choice key="memory"/);
  const expert = await assembleGuide(req, none, read, '', false);
  assert.match(expert.text, /Use `ask_user`/);
  assert.doesNotMatch(expert.text, /<Ask\b|<Choice\b|## Inline questions/);
  const expertPage = await assembleGuide({ ...req, target: 'page' }, new Set(expert.sent), read, '', false);
  assert.deepEqual(expertPage.sent, ['components', 'html', 'page']);
  assert.match(expertPage.text, /<Ask key="cache"/);
});

test('a page gets the design and page parts, the page frame and the saved components', async () => {
  const out = await assembleGuide({ task: 'a review', pattern: 'review', target: 'page' }, new Set(['writing']), read, '# Saved components\n\nNone yet.');
  assert.deepEqual(out.sent, ['components', 'html', 'page']);
  assert.match(out.text, /^The page is for: a review\nWrite it to \.centurion\/pages/);
  assert.match(out.text, /The writing rules are the ones from your earlier/);
  for (const part of ['# Visual components', '# Designing HTML', '# Writing a page', '<c-visual>', '# Review', '### Forms that fit', '<!doctype html>', '# Saved components']) assert.ok(out.text.includes(part), part);
  assert.doesNotMatch(out.text, /<c-decision|## In a reply/);
});

test("a chat's replacement wins, per file", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'centurion-guide-'));
  try {
    mkdirSync(path.join(dir, 'patterns'));
    writeFileSync(path.join(dir, 'writing.md'), '# Our house rules');
    writeFileSync(path.join(dir, 'patterns', 'plan.md'), '# Our plans\n\n## In a reply\n\nTimelines.\n\n## On a page\n\nNone.');
    const out = await assembleGuide({ task: 't', pattern: 'plan' }, none, guideReader([dir, guideDir]));
    assert.ok(out.text.includes('# Our house rules') && !out.text.includes('# Writing an explanation'));
    assert.ok(out.text.includes('# Visual components'), 'the packaged components');
    assert.ok(out.text.includes('Timelines.') && !out.text.includes('None.'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every recipe says when it fits and what is cheaper, has working HTML and says what to adapt', async () => {
  const names = await read.list('recipes');
  assert.ok(names.length >= 5, `found ${names.length} recipes`);
  for (const n of names) {
    const text = await read(`recipes/${n}`);
    assert.match(text, /^# .+/m, n);
    assert.ok(recipeSummary(text), `${n}: a **Fits:** line`);
    assert.match(text, /^\*\*Cheaper:\*\* .+/m, n);
    assert.match(text, /^\*\*Adapt:\*\* .+/m, n);
    const html = /^```html\n([\s\S]*?)^```$/m.exec(text)?.[1];
    assert.ok(html, `${n}: an html example`);
    assert.deepEqual(checkPageText(html, { inline: true }).map((i) => i.message), [], `${n} in a reply`);
    const onPage = checkPageText(html).filter((i) => !/^No <(title|h1)>/.test(i.message));
    assert.deepEqual(onPage.map((i) => i.message), [], `${n} on a page`);
  }
});

test('the HTML part lists the recipes; recipe returns them in full', async () => {
  const page = await assembleGuide({ task: 't', target: 'page' }, none, read);
  const html = await assembleGuide({ task: 't', html: true }, none, read);
  const plain = await assembleGuide({ task: 't' }, none, read);
  for (const out of [page, html]) {
    assert.match(out.text, /## Recipes/);
    assert.match(out.text, /- `option-switch`: options that look different/);
  }
  assert.doesNotMatch(plain.text, /## Recipes/, 'a plain reply guide has no HTML part');
  assert.doesNotMatch(page.text, /\*\*Adapt:\*\*/, 'only the list, not the recipes');

  const one = await assembleGuide({ task: 't', recipe: 'lanes' }, new Set(['writing', 'components']), read);
  assert.match(one.text, /^# Lanes$/m);
  assert.match(one.text, /\*\*Adapt:\*\*/);
  const two = await assembleGuide({ task: 't', recipe: ['lanes', 'option-switch.md'] }, new Set(['writing', 'components']), read);
  assert.ok(two.text.includes('# Lanes') && two.text.includes('# Option switch'));
  const unknown = await assembleGuide({ task: 't', recipe: 'gantt' }, new Set(['writing', 'components']), read);
  assert.match(unknown.text, /No recipe named "gantt"\. Recipes: annotated-mockup, .*state-walkthrough\./);
});

test("a chat's recipes replace or add to the packaged ones", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'centurion-recipes-'));
  try {
    mkdirSync(path.join(dir, 'recipes'));
    writeFileSync(path.join(dir, 'recipes', 'lanes.md'), '# Our lanes\n\n**Fits:** our own timelines.');
    writeFileSync(path.join(dir, 'recipes', 'funnel.md'), '# Funnel\n\n**Fits:** drop-off between steps.');
    const r = guideReader([dir, guideDir]);
    const out = await assembleGuide({ task: 't', html: true, recipe: 'lanes' }, none, r);
    assert.match(out.text, /- `lanes`: our own timelines\./);
    assert.match(out.text, /- `funnel`: drop-off between steps\./);
    assert.match(out.text, /- `option-switch`:/);
    assert.ok(out.text.includes('# Our lanes') && !out.text.includes('# Lanes'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
