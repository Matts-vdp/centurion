import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { checkPage } = await import('../src/pagecheck.ts');
const { markLines, recordVersion, listVersions, currentVersion, versionFile, servePage, PageHost } = await import('../src/pages.ts');

const dir = mkdtempSync(path.join(os.tmpdir(), 'centurion-pages-'));
mkdirSync(path.join(dir, 'src'));
mkdirSync(path.join(dir, '.centurion', 'pages'), { recursive: true });
writeFileSync(path.join(dir, 'src', 'a.ts'), 'one\ntwo\nthree\n');
test.after(() => rmSync(dir, { recursive: true, force: true }));

const page = (body, head = '') => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>T</title>
${head}</head>
<body>
<h1>A claim</h1>
${body}
</body>
</html>`;
const messages = (html) => checkPage(html).map((i) => i.message);

test('a clean page has no warnings', () => {
  const html = page(`<p>Short and to the point.</p>
<ul><li>One</li><li>Two</li></ul>
<c-decision key="cache" recommend="mem"><h2>Where?</h2>
  <c-option key="mem" title="Memory"><c-fact name="Then">A map</c-fact></c-option>
  <c-option key="redis" title="Redis"><c-fact name="Then">A client</c-fact></c-option>
</c-decision>
<c-code file="src/a.ts" lines="1-2"></c-code>`, '<style>.x { color: var(--text); border-bottom: 1px solid var(--line); }</style>');
  assert.deepEqual(checkPage(html), []);
});

test('density: long runs, long paragraphs, too much prose', () => {
  const sentence = 'This sentence has exactly eight words in it. ';
  const html = page(`<p>${sentence.repeat(5)}</p><p>${sentence.repeat(3)}</p><p>${sentence.repeat(3)}</p><p>${sentence.repeat(3)}</p>`);
  const m = messages(html);
  assert.ok(m.some((x) => /paragraph of 5 sentences/.test(x)), m.join('\n'));
  assert.ok(m.some((x) => /words of running text in a row/.test(x)), m.join('\n'));
  const long = page(Array.from({ length: 30 }, () => `<h2>H</h2><p>${sentence.repeat(3)}</p>`).join('\n'));
  assert.ok(messages(long).some((x) => /words of prose on the page/.test(x)));
});

test('a list or picture breaks a run of prose', () => {
  const sentence = 'This sentence has exactly eight words in it. ';
  const html = page(`<p>${sentence.repeat(3)}</p><ul><li>x</li></ul><p>${sentence.repeat(3)}</p>`);
  assert.ok(!messages(html).some((x) => /running text/.test(x)));
});

test('lists, tables and options over budget', () => {
  const html = page(`<ul>${'<li>x</li>'.repeat(9)}</ul>
<table>${'<tr><td>x</td></tr>'.repeat(15)}</table>
<c-decision key="q">${['a', 'b', 'c', 'd', 'e'].map((k) => `<c-option key="${k}" title="${k}"></c-option>`).join('')}</c-decision>`);
  const m = messages(html);
  assert.ok(m.some((x) => /list of 9 items/.test(x)));
  assert.ok(m.some((x) => /table of 15 rows/.test(x)));
  assert.ok(m.some((x) => /5 options/.test(x)));
});

test('the kit: unknown tags, missing attributes, a recommendation that names nothing', () => {
  const html = page(`<c-card>x</c-card><c-decision recommend="z"><c-option title="A"></c-option></c-decision><c-code></c-code>`);
  const m = messages(html);
  assert.ok(m.some((x) => /<c-card> is not a kit component/.test(x)));
  assert.ok(m.some((x) => /<c-decision> needs a key/.test(x)));
  assert.ok(m.some((x) => /<c-option> needs a key/.test(x)));
  assert.ok(m.some((x) => /<c-code> needs a file/.test(x)));
  assert.ok(m.some((x) => /recommend="z" names no option/.test(x)));
  assert.ok(!checkPage(page('<c-card>x</c-card>'), { extraTags: ['c-card'] }).some((i) => /c-card/.test(i.message)));
});

test('banned CSS, inline colours, preselection, emoji, network', () => {
  const html = page(`<p style="color: #c00">x</p><input type="radio" checked><p>Done ✅</p>
<img src="shot.png"><script src="https://cdn.example.com/x.js"></script>`,
  `<style>
  .card { border-left: 3px solid var(--accent); }
  .eyebrow { text-transform: uppercase; letter-spacing: 0.1em; }
  .hero { background: linear-gradient(red, blue); }
  :root { --mine: #123456; }
</style>`);
  const m = messages(html);
  for (const re of [/border-left/, /uppercase/, /letter-spacing/, /gradient/, /colours? written out/, /starts checked/, /Emoji/, /shot\.png/, /loads from the network/]) {
    assert.ok(m.some((x) => re.test(x)), `${re} in\n${m.join('\n')}`);
  }
  // The custom property and the one written colour: one warning counting one.
  assert.ok(m.some((x) => /^1 colour written out/.test(x)), m.join('\n'));
});

test('text symbols are not emoji', () => {
  const m = messages(page('<p>Rated ★★★ · ✓ done · → next · © 2026</p>'));
  assert.ok(!m.some((x) => /Emoji/.test(x)), m.join('\n'));
  assert.ok(messages(page('<p>Rated ⭐</p>')).some((x) => /Emoji/.test(x)));
  assert.ok(messages(page('<p>Done ✔️</p>')).some((x) => /Emoji/.test(x)));
});

test('kit blocks: contents and settled decisions', () => {
  const opts = '<h2>Where?</h2><c-option key="memory" title="In memory"></c-option><c-option key="redis" title="In Redis"></c-option>';
  const ok = page(`<c-contents></c-contents><c-decision key="cache" settled="memory">${opts}</c-decision>
<c-decision key="pick" settled="memory, redis">${opts}</c-decision><c-decision key="words" settled="Neither, keep both behind a flag">${opts}</c-decision>`);
  assert.deepEqual(messages(ok), []);
  const bad = messages(page(`<c-decision key="cache" settled="disk">${opts}</c-decision>`));
  assert.ok(bad.some((x) => /settled="disk" names no option/.test(x)), bad.join(' | '));
});

test('warnings carry source lines', () => {
  const html = page('<p>ok</p>\n<c-card></c-card>');
  const issue = checkPage(html).find((i) => /c-card/.test(i.message));
  assert.equal(issue.line, html.split('\n').findIndex((l) => l.includes('<c-card>')) + 1);
});

test('markLines marks body elements with their source line, not scripts or the head', () => {
  const html = page('<p>a</p>\n<div>\n  <span>b</span></div>\n<script>const s = "<b>";</script>');
  const out = markLines(html);
  const lineOf = (needle) => html.split('\n').findIndex((l) => l.includes(needle)) + 1;
  assert.match(out, new RegExp(`<p data-c-line="${lineOf('<p>a')}">a`));
  assert.match(out, new RegExp(`<span data-c-line="${lineOf('<span>')}">b`));
  assert.match(out, /const s = "<b>";/);
  assert.doesNotMatch(out, /<title data-c-line/);
  assert.doesNotMatch(out, /<body data-c-line/);
});

test('versions: a copy per shown change, none when unchanged', async () => {
  const file = path.join(dir, '.centurion', 'pages', 'p.html');
  writeFileSync(file, page('<p>one</p>'));
  assert.equal(await recordVersion(file), 1);
  assert.equal(await recordVersion(file), 1);
  writeFileSync(file, page('<p>two</p>'));
  assert.equal(await currentVersion(file, await listVersions(file)), null);
  assert.equal(await recordVersion(file), 2);
  assert.deepEqual((await listVersions(file)).map((v) => v.n), [1, 2]);
  assert.equal(await currentVersion(file, await listVersions(file)), 2);
  assert.match(readFileSync(versionFile(file, 1), 'utf8'), /one/);
  assert.ok(existsSync(path.join(dir, '.centurion', 'pages', '.versions', 'p.v2.html')));
});

test('servePage inlines the kit and the bridge, bakes <c-code>, keeps the file clean', async () => {
  const file = path.join(dir, '.centurion', 'pages', 'code.html');
  const source = page('<c-code file="src/a.ts" lines="1-2"></c-code><c-code file="src/missing.ts"></c-code>');
  writeFileSync(file, source);
  const { html, warnings } = await servePage(file, [dir]);
  assert.match(html, /<style data-c-kit>/);
  assert.match(html, /CenturionBridge/);
  assert.match(html, /<c-code[^>]*data-c-line="\d+"[^>]*data-baked>/);
  assert.match(html, /two/);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /missing\.ts/);
  assert.equal(readFileSync(file, 'utf8'), source);
});

test('the pages origin serves only granted files, with a strict CSP', async () => {
  const host = new PageHost();
  const port = await host.listen('127.0.0.1', 0);
  try {
    const file = path.join(dir, '.centurion', 'pages', 'p.html');
    const key = host.keyFor(file, [dir]);
    assert.equal(host.keyFor(file, [dir]), key);
    const ok = await fetch(`http://127.0.0.1:${port}/p/${key}`);
    assert.equal(ok.status, 200);
    const csp = ok.headers.get('content-security-policy');
    assert.match(csp, /default-src 'none'/);
    assert.match(csp, /sandbox allow-scripts allow-forms/);
    assert.match(csp, /connect-src 'none'/);
    assert.match(await ok.text(), /two/);
    assert.equal((await fetch(`http://127.0.0.1:${port}/p/${'x'.repeat(24)}`)).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/agents`)).status, 404);
    // A grant outside the roots is refused.
    const outside = host.keyFor(path.join(os.tmpdir(), 'elsewhere.html'), [path.join(dir, 'src')]);
    assert.equal((await fetch(`http://127.0.0.1:${port}/p/${outside}`)).status, 403);
  } finally {
    host.close();
  }
});

test('show waits for a layout report, and not without viewers', async () => {
  const host = new PageHost();
  let shown = null;
  host.on('shown', (s) => (shown = s));
  assert.equal(await host.show({ agentId: 'a', path: 'p', title: null, version: 1 }, 5000), null);
  host.viewers = () => 1;
  const wait = host.show({ agentId: 'a', path: 'p', title: null, version: 1 }, 5000);
  assert.ok(host.report(shown.request, { width: 600, height: 900, issues: [] }));
  assert.deepEqual(await wait, { width: 600, height: 900, issues: [] });
  assert.equal(host.report(shown.request, { width: 1, height: 1, issues: [] }), false);
  assert.equal(await host.show({ agentId: 'a', path: 'p', title: null, version: 1 }, 50), null);
});
