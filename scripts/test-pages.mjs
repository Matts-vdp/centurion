import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { EventEmitter, once } from 'node:events';
import os from 'node:os';
import path from 'node:path';

const { checkPage } = await import('../src/pagecheck.ts');
const { markLines, recordVersion, listVersions, currentVersion, versionFile, servePage, PageHost } = await import('../src/pages.ts');
const { startServer } = await import('../src/server.ts');
const { displayTools } = await import('../src/display.ts');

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
const messages = async (html) => (await checkPage(html)).map((i) => i.message);

test('a clean page has no warnings', async () => {
  const html = page(`<p>Short and to the point.</p>
<ul><li>One</li><li>Two</li></ul>
<c-visual>
<Ask key="cache" title="Where?" recommend="mem">
  <Choice key="mem" title="Memory" />
  <Choice key="redis" title="Redis" />
</Ask>
<Code file="src/a.ts" line="1">one</Code>
</c-visual>`, '<style>.x { color: var(--text); border-bottom: 1px solid var(--line); }</style>');
  assert.deepEqual(await checkPage(html, { references: { roots: [dir] } }), []);
});

test('density: long runs, long paragraphs, too much prose', async () => {
  const sentence = 'This sentence has exactly eight words in it. ';
  const html = page(`<p>${sentence.repeat(5)}</p><p>${sentence.repeat(3)}</p><p>${sentence.repeat(3)}</p><p>${sentence.repeat(3)}</p>`);
  const m = await messages(html);
  assert.ok(m.some((x) => /paragraph of 5 sentences/.test(x)), m.join('\n'));
  assert.ok(m.some((x) => /words of running text in a row/.test(x)), m.join('\n'));
  const long = page(Array.from({ length: 30 }, () => `<h2>H</h2><p>${sentence.repeat(3)}</p>`).join('\n'));
  assert.ok((await messages(long)).some((x) => /words of prose on the page/.test(x)));
});

test('a list or picture breaks a run of prose', async () => {
  const sentence = 'This sentence has exactly eight words in it. ';
  const html = page(`<p>${sentence.repeat(3)}</p><ul><li>x</li></ul><p>${sentence.repeat(3)}</p>`);
  assert.ok(!(await messages(html)).some((x) => /running text/.test(x)));
});

test('lists, tables and options over budget', async () => {
  const html = page(`<ul>${'<li>x</li>'.repeat(9)}</ul>
<table>${'<tr><td>x</td></tr>'.repeat(15)}</table>
<c-visual><Ask key="q" title="Which?">${['a', 'b', 'c', 'd', 'e'].map((k) => `<Choice key="${k}" title="${k}" />`).join('')}</Ask></c-visual>`);
  const m = await messages(html);
  assert.ok(m.some((x) => /list of 9 items/.test(x)));
  assert.ok(m.some((x) => /table of 15 rows/.test(x)));
  assert.ok(m.some((x) => /5 options/.test(x)));
});

test('the kit: unknown c- tags, unless they are saved components', async () => {
  const m = await messages(page('<c-card>x</c-card>'));
  assert.ok(m.some((x) => /<c-card> is not a kit component/.test(x)), m.join('\n'));
  assert.deepEqual(await checkPage(page('<c-card>x</c-card>'), { extraTags: ['c-card'] }), []);
});

test('banned CSS, inline colours, preselection, emoji, network', async () => {
  const html = page(`<p style="color: #c00">x</p><input type="radio" checked><p>Done ✅</p>
<img src="shot.png"><script src="https://cdn.example.com/x.js"></script>`,
  `<style>
  .card { border-left: 3px solid var(--accent); }
  .eyebrow { text-transform: uppercase; letter-spacing: 0.1em; }
  .hero { background: linear-gradient(red, blue); }
  :root { --mine: #123456; }
</style>`);
  const m = await messages(html);
  for (const re of [/border-left/, /uppercase/, /letter-spacing/, /gradient/, /colours? written out/, /starts checked/, /Emoji/, /shot\.png/, /loads from the network/]) {
    assert.ok(m.some((x) => re.test(x)), `${re} in\n${m.join('\n')}`);
  }
  // The custom property and the one written colour: one warning counting one.
  assert.ok(m.some((x) => /^1 colour written out/.test(x)), m.join('\n'));
});

test('text symbols are not emoji', async () => {
  const m = await messages(page('<p>Rated ★★★ · ✓ done · → next · © 2026</p>'));
  assert.ok(!m.some((x) => /Emoji/.test(x)), m.join('\n'));
  assert.ok((await messages(page('<p>Rated ⭐</p>'))).some((x) => /Emoji/.test(x)));
  assert.ok((await messages(page('<p>Done ✔️</p>'))).some((x) => /Emoji/.test(x)));
});

test('contents and settled questions are fine', async () => {
  const choices = '<Choice key="memory" title="In memory" /><Choice key="redis" title="In Redis" />';
  const html = page('<c-contents></c-contents><h2>Where?</h2><c-visual><Ask key="cache" title="Where?" settled="memory">' + choices + '</Ask></c-visual>');
  assert.deepEqual(await checkPage(html), []);
});

test('warnings carry source lines', async () => {
  const html = page('<p>ok</p>\n<c-card></c-card>');
  const issue = (await checkPage(html)).find((i) => /c-card/.test(i.message));
  assert.equal(issue.line, html.split('\n').findIndex((l) => l.includes('<c-card>')) + 1);
});

test('pagecheck names unknown Mermaid headers at their pre and skips non-diagram examples', async () => {
  const html = page(`<!-- <pre class="mermaid">example</pre> -->
<script>const example = '<pre class="mermaid">example</pre>';</script>
<template><pre class="mermaid">example</pre></template>
<pre class="mermaid-sample">ordinary code</pre>
<pre title='class="mermaid"'>ordinary code</pre>
<pre class="sample mermaid">
%% A comment
flowchart LR
A --&gt; B
</pre>
<pre class=mermaid>
---
title: Reply
---
sequenceDiagram
A-&gt;&gt;B: Hello
</pre>
<pre class='mermaid'>flowchartish LR</pre>`);
  const issues = await checkPage(html);
  assert.equal(issues.length, 1, JSON.stringify(issues));
  assert.equal(issues[0].line, html.split('\n').findIndex((line) => line.includes('flowchartish')) + 1);
  assert.match(issues[0].message, /known Mermaid diagram type/);
});

test('visual checks point at page source lines and check references in order across roots', async () => {
  const html = page(`<!-- <c-visual><Bogus /></c-visual> -->
<c-visual title="A > B">
<Card title="Linked file" link="file:src/missing.ts:5" />
<Card title="Expert" link="expert:found" />
<Code file="src/a.ts" line="2">wrong</Code>
<Code file="src/gone.ts">gone</Code>
<Image src="file:missing.png" />
<Card title="Style" colour="red" />
</c-visual>
<c-visual>
<script type='text/x-visual' data-example>
<Bogus />
<Ask key="one" title="First?"><Choice key="yes" title="Yes" /></Ask>
</script>
</c-visual>
<c-visual><Ask key="one" title="Duplicate?"><Choice key="yes" title="Yes" /></Ask></c-visual>`);
  const issues = await checkPage(html, { references: { roots: [path.join(dir, 'empty'), dir], expertExists: (name) => name === 'found' } });
  const line = (needle) => html.split('\n').findIndex((text) => text.includes(needle)) + 1;
  assert.equal(issues.length, 7, JSON.stringify(issues));
  for (const [needle, message] of [
    ['Linked file', /no such file/], ['wrong', /doesn't match/], ['gone.ts', /no such file/],
    ['missing.png', /no such image/], ['colour=', /colour/], ['<Bogus />\n', /not an element/], ['Duplicate?', /Duplicate question key/],
  ]) {
    const at = needle.endsWith('\n') ? html.split('\n').findIndex((text) => text === needle.trim()) + 1 : line(needle);
    assert.ok(issues.some((i) => i.line === at && message.test(i.message)), `${needle}: ${JSON.stringify(issues)}`);
  }
});

test('each removed tag gets one warning that names its replacement, at its first line', async () => {
  const replacements = {
    'c-decision': /<Ask>.*<Choice>/, 'c-option': /<Choice>/, 'c-fact': /<Choice>.*Card rows/, 'c-sketch': /<Choice>/,
    'c-steps': /<Steps>/, 'c-step': /<Step>/, 'c-linked': /<Linked>/, 'c-code': /<Code file=/,
  };
  const use = Object.keys(replacements).map((tag) => '<' + tag + '></' + tag + '>').join('\n');
  const html = page(use + '\n' + use);
  const issues = await checkPage(html);
  assert.equal(issues.length, 8, JSON.stringify(issues));
  for (const [tag, replacement] of Object.entries(replacements)) {
    const mine = issues.filter((i) => i.message.startsWith('<' + tag + '> is gone'));
    assert.equal(mine.length, 1, tag);
    assert.match(mine[0].message, replacement, tag);
    assert.equal(mine[0].line, html.split('\n').findIndex((l) => l.startsWith('<' + tag + '>')) + 1, tag);
  }
  // A saved component of that name is the page's own.
  assert.deepEqual(await checkPage(page('<c-steps></c-steps>'), { extraTags: ['c-steps'] }), []);
  // The old component's own attributes are no longer checked: the one warning says it all.
  assert.equal((await messages(page('<c-decision recommend="z"></c-decision>'))).length, 1);
});

test('each removed class gets one warning that names its replacement', async () => {
  const uses = {
    'c-lede': ['<p class="c-lede">x</p>', /first paragraph after the <h1> is styled/],
    'c-facts': ['<dl class="facts c-facts"><dt>Why</dt><dd>' + 'One process serves every request, so a map in memory sees every token it issued. '.repeat(2) + '</dd></dl>', /Card row.*plain <dl> is for short attributes/],
    'c-risks': ['<dl class="c-risks"><dt>A</dt><dd>B. Then C.</dd></dl>', /Card row with tone="warn"/],
    'c-compare': ['<table class="c-compare"></table>', /plain <table>.*<ins>.*<del>/],
    'c-assume': ["<ol class='c-assume'><li>x</li></ol>", /<Assumes> with an <Assume>/],
    'c-state': ['<span class=c-state data-state="done">Done</span>', /<State state="done">/],
  };
  const all = Object.values(uses).map(([html]) => html).join('\n');
  const issues = await checkPage(page(all + '\n' + all));
  assert.equal(issues.length, 6, JSON.stringify(issues));
  for (const [name, [, replacement]] of Object.entries(uses)) {
    const mine = issues.filter((i) => i.message.includes('.' + name + ' is gone'));
    assert.equal(mine.length, 1, name);
    assert.match(mine[0].message, replacement, name);
  }
  // Other classes, and the same words outside a class, are fine.
  assert.deepEqual(await checkPage(page('<p class="c-facts-of-life my-c-state">c-lede</p><!-- <p class="c-lede"> -->')), []);
});

test('an HTML block in a reply gets the same warnings', async () => {
  const { checkHtmlBlock } = await import('../src/pagecheck-text.ts');
  const issues = checkHtmlBlock('<span class="c-state">x</span><c-code file="a"></c-code>');
  assert.deepEqual(issues.map((i) => /(c-\w+)/.exec(i.message)[1]), ['c-state', 'c-code']);
});

test('a <dl> is for short attributes: one warning when a value runs past a line or into a second sentence', async () => {
  const dl = (body) => page('<dl>\n' + body + '\n</dl>');
  const short = '<dt>Branch</dt><dd><code>fix/retry</code></dd><dt>Took</dt><dd>12 min, 3.5 s per run, e.g. on v1.2 of the CLI</dd>';
  assert.deepEqual(await checkPage(dl(short)), []);
  assert.deepEqual(await checkPage(dl('<dt>A</dt><dd>' + 'x'.repeat(80) + '</dd>')), []);

  const long = 'The bar used the sunken surface, so it read as a hole in the page rather than as a part of it';
  const issues = await checkPage(dl('<dt>Colour</dt><dd>' + long + '</dd>\n<dt>Mode</dt><dd>' + long + '</dd>'));
  assert.equal(issues.length, 1, JSON.stringify(issues));
  assert.equal(issues[0].line, dl('<dt>Colour</dt>').split('\n').findIndex((l) => l.includes('Colour')) + 1);
  assert.match(issues[0].message, /of about 90 characters.*Card row in <c-visual>/);

  assert.match((await messages(dl('<dt>Why</dt><dd>It is gone. Nothing reads it.</dd>')))[0], /of more than one sentence/);
  // Inline markup counts as its text, and omitted end tags close at the next term.
  assert.equal((await messages(dl('<dt>A</dt><dd><code>' + 'x'.repeat(50) + '</code> <b>' + 'y'.repeat(50) + '</b>'))).length, 1);
  assert.deepEqual(await checkPage(dl('<dt>A<dd>' + 'x'.repeat(50) + '<dt>B<dd>' + 'y'.repeat(50))), []);
  assert.deepEqual(await checkPage(dl('<div><dt>A</dt><dd>' + 'x'.repeat(50) + '</dd><dd>' + 'y'.repeat(50) + '</dd></div>')), []);
  // Two lists, two warnings; visual markup in a value isn't counted.
  assert.equal((await messages(page('<dl><dt>a</dt><dd>' + long + '</dd></dl><dl><dt>b</dt><dd>' + long + '</dd></dl>'))).filter((m) => /<dl> value/.test(m)).length, 1);
  assert.equal((await checkPage(page('<dl><dt>a</dt><dd>' + long + '</dd></dl>\n<dl><dt>b</dt><dd>' + long + '</dd></dl>'))).length, 2);
  assert.deepEqual(await checkPage(dl('<dt>A</dt><dd><c-visual><State state="done">' + 'x'.repeat(30) + '</State></c-visual></dd>')), []);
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

test('servePage inlines the kit and the bridge, bakes the visuals, keeps the file clean', async () => {
  const file = path.join(dir, '.centurion', 'pages', 'code.html');
  const source = page('<c-visual><Code file="src/a.ts" line="1">one\ntwo</Code><Code file="src/missing.ts" line="1">x</Code></c-visual>');
  writeFileSync(file, source);
  const { html, warnings } = await servePage(file, [dir]);
  assert.match(html, /<style data-c-kit>/);
  assert.match(html, /CenturionBridge/);
  assert.match(html, /<c-visual data-c-line="\d+">/);
  assert.match(html, /<script type="application\/json" data-c-code>/);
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

// ---------- the standalone copy: the route and export_page ----------

const decision = (label) => page(`<p>${label}</p><c-visual>
<Ask key="cache" title="Where?"><Choice key="memory" title="Memory" /></Ask>
<Code file="src/a.ts" line="1">one</Code>
</c-visual>`);
const picked = { key: 'cache', question: 'Where?', choices: [{ key: 'memory', title: 'Memory' }], other: null, remarks: {} };
const savedAnswers = (html) => {
  const m = /<script type="application\/json" data-c-kit data-c-answers>([\s\S]*?)<\/script>/.exec(html);
  return m ? JSON.parse(m[1]) : null;
};

test('the export route downloads the version shown, with the reported answers on the current one', async () => {
  const file = path.join(dir, '.centurion', 'pages', 'plan é.html');
  writeFileSync(file, decision('first draft'));
  await recordVersion(file);
  writeFileSync(file, decision('second draft').replace('</body>', '<pre class="mermaid">flowchart LR\nA --&gt; B</pre></body>'));
  await recordVersion(file);

  const pages = new PageHost();
  const manager = Object.assign(new EventEmitter(), { pages, pageFoldersOf: () => ({ roots: [dir] }) });
  const log = console.log;
  console.log = () => {};
  const server = startServer(manager, { host: '127.0.0.1', port: 0, pagesPort: 0, token: 't', permissionMode: 'auto', stateFile: '', orchestratorFolder: dir, uiDir: dir });
  try {
    await once(server, 'listening');
    console.log = log;
    const base = `http://127.0.0.1:${server.address().port}/api/agents/a/page`;
    const auth = { authorization: 'Bearer t' };
    const query = `path=${encodeURIComponent(file)}`;
    const get = (extra = '') => fetch(`${base}/export?${query}${extra}`, { headers: auth });
    const report = (answers) => fetch(`${base}/answers?${query}`, { method: 'POST', headers: auth, body: JSON.stringify({ answers }) });

    const plain = await get();
    assert.equal(plain.status, 200);
    assert.equal(plain.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(plain.headers.get('content-disposition'), `attachment; filename="plan _.html"; filename*=UTF-8''plan%20%C3%A9.html`);
    assert.match(plain.headers.get('content-security-policy'), /sandbox/, "never runs in the UI's origin");
    const html = await plain.text();
    assert.match(html, /second draft/);
    assert.match(html, /<style data-c-kit>/);
    assert.match(html, /<script type="application\/json" data-c-code>/);
    assert.doesNotMatch(html, /CenturionBridge|centurion-page|data-c-line="/, 'the standalone copy, not the hosted one');
    assert.equal(savedAnswers(html), null);

    const info = await (await fetch(`${base}?${query}`, { headers: auth })).json();
    const tab = `http://127.0.0.1:${info.port}/p/${info.key}`;
    assert.match(await (await fetch(tab)).text(), /<pre[^>]*class="mermaid">flowchart/);
    const document = await (await fetch(`${base}/document?${query}`, { headers: auth })).json();
    assert.equal(document.diagramKeys.length, 1);
    const key = document.diagramKeys[0];
    const pair = { key, light: '<svg id="cached-light"></svg>', dark: '<svg id="cached-dark"></svg>' };
    const reportDiagram = (diagram) => fetch(`${base}/diagrams?${query}`, { method: 'POST', headers: auth, body: JSON.stringify(diagram) });
    assert.equal((await reportDiagram({ ...pair, dark: '<script></script>' })).status, 400);
    assert.deepEqual(await (await reportDiagram(pair)).json(), { kept: true });
    assert.match(await (await fetch(tab)).text(), /data-c-mermaid-dark[^>]*><svg id="cached-dark"/);
    assert.match(await (await get()).text(), /data-c-mermaid-light[^>]*><svg id="cached-light"/);
    assert.match(await (await get('&version=2')).text(), /cached-light/, 'a kept version can use the same source rendering');
    assert.doesNotMatch(await (await get('&version=1')).text(), /cached-light/);

    assert.deepEqual(await (await report([{ ...picked, extra: 'dropped' }])).json(), { kept: 1 });
    assert.deepEqual(savedAnswers(await (await get()).text()), [picked]);
    assert.deepEqual(savedAnswers(await (await get('&version=2')).text()), [picked], 'version 2 is the current file');
    const old = await (await get('&version=1')).text();
    assert.match(old, /first draft/);
    assert.equal(savedAnswers(old), null, 'an earlier version has no answers');

    assert.deepEqual(await (await report([])).json(), { kept: 0 });
    assert.equal(savedAnswers(await (await get()).text()), null);
    assert.equal((await report('nope')).status, 400);
    assert.equal((await get('&version=9')).status, 404);
    assert.equal((await fetch(`${base}/export?${query}`)).status, 401);
    assert.equal((await fetch(`${base}/export?path=${encodeURIComponent(path.join(os.tmpdir(), 'x.html'))}`, { headers: auth })).status, 403);
  } finally {
    console.log = log;
    server.closeAllConnections();
    server.close();
    pages.close();
  }
});

test('export_page writes only .html files inside the roots, outside .centurion/pages/, and overwrites only when asked', async () => {
  const own = path.join(dir, 'export', 'own');
  const shared = path.join(dir, 'export', 'shared');
  const outside = path.join(dir, 'export', 'outside');
  const pagesDir = path.join(own, '.centurion', 'pages');
  for (const d of [pagesDir, path.join(own, 'src'), shared, outside]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(own, 'src', 'a.ts'), 'one\ntwo\n');
  const source = path.join(pagesDir, 'plan.html');
  writeFileSync(source, decision('the plan'));

  const pages = new PageHost();
  const manager = { pages, pageFoldersOf: () => ({ roots: [own, shared] }) };
  const tool = displayTools(manager, 'a').find((t) => t.name === 'export_page');
  const run = async (to, overwrite, from = '.centurion/pages/plan.html') => {
    const r = await tool.handler({ path: from, to, ...(overwrite === undefined ? {} : { overwrite }) }, {});
    return { text: r.content[0].text, failed: r.isError === true };
  };

  const first = await run('docs/plans/plan.html');
  assert.equal(first.failed, false, first.text);
  const copy = path.join(own, 'docs', 'plans', 'plan.html');
  assert.ok(first.text.includes(copy), first.text);
  assert.match(first.text, /\(\d+ KB\)/);
  assert.match(first.text, /Exported without answers/);
  assert.match(readFileSync(copy, 'utf8'), /the plan[\s\S]*<script type="application\/json" data-c-code>/);
  assert.equal(readFileSync(source, 'utf8'), decision('the plan'), 'the page is untouched');

  pages.keepAnswers(source, [picked]);
  const again = await run('docs/plans/plan.html');
  assert.ok(again.failed && /already exists/.test(again.text), again.text);
  assert.equal(savedAnswers(readFileSync(copy, 'utf8')), null, 'left as it was');
  const over = await run('docs/plans/plan.html', true);
  assert.match(over.text, /Answers: 1 included/);
  assert.deepEqual(savedAnswers(readFileSync(copy, 'utf8')), [picked]);

  assert.equal((await run(path.join(shared, 'out.html'))).failed, false, 'an absolute path in the second root');
  assert.ok(existsSync(path.join(shared, 'out.html')));

  const refuses = async (to, why, overwrite) => {
    const r = await run(to, overwrite);
    assert.ok(r.failed && why.test(r.text), `${to}: ${r.text}`);
  };
  await refuses('../outside/x.html', /outside your folders/, true);
  await refuses(path.join(outside, 'x.html'), /outside your folders/, true);
  await refuses('docs/plan.md', /must end in \.html/);
  await refuses('docs/plan.htm', /must end in \.html/);
  await refuses('.centurion/pages/copy.html', /centurion\/pages/);
  await refuses('.centurion/pages/plan.html', /centurion\/pages/, true);
  // A page kept elsewhere is not replaced by its own copy.
  writeFileSync(path.join(own, 'site.html'), decision('a page elsewhere'));
  const itself = await run('site.html', true, 'site.html');
  assert.ok(itself.failed && /page itself/.test(itself.text), itself.text);
  assert.equal(readFileSync(path.join(own, 'site.html'), 'utf8'), decision('a page elsewhere'));
  await refuses('.centurion/pages/.versions/x.html', /centurion\/pages/);
  await refuses(path.join(shared, '.centurion', 'pages', 'x.html'), /centurion\/pages/);
  mkdirSync(path.join(own, 'folder.html'));
  await refuses('folder.html', /is a folder/, true);
  writeFileSync(path.join(own, 'file'), 'x');
  await refuses('file/x.html', /is a file, not a folder|leads nowhere/);

  // Links (junctions on Windows, which need no rights).
  symlinkSync(outside, path.join(own, 'out-link'), 'junction');
  symlinkSync(pagesDir, path.join(own, 'pages-link'), 'junction');
  symlinkSync(path.join(dir, 'export', 'gone'), path.join(own, 'dead-link'), 'junction');
  await refuses('out-link/x.html', /through a link/);
  await refuses('out-link/new/x.html', /through a link/);
  await refuses('pages-link/x.html', /centurion\/pages/);
  await refuses('dead-link/x.html', /leads nowhere/);
  if (process.platform === 'win32') {
    await refuses('.centurion./pages/x.html', /not a valid file path/);
    await refuses('notes.md:x.html', /not a valid file path/);
  }
  assert.ok(!existsSync(path.join(outside, 'x.html')));
  assert.ok(!existsSync(path.join(pagesDir, 'x.html')) && !existsSync(path.join(pagesDir, 'copy.html')));

  const noPage = await run('docs/x.html', false, 'missing.html');
  assert.ok(noPage.failed && /no such file/.test(noPage.text));
  writeFileSync(path.join(pagesDir, 'broken.html'), page('<c-visual><Code file="src/none.ts" line="1">x</Code></c-visual>'));
  const warned = await run('docs/broken.html', false, '.centurion/pages/broken.html');
  assert.equal(warned.failed, false);
  assert.match(warned.text, /Warnings[\s\S]*src\/none\.ts/);

  writeFileSync(path.join(pagesDir, 'diagram.html'), page('<pre class="mermaid">flowchart LR\nA --&gt; B</pre>'));
  const undrawn = await run('docs/diagram.html', false, '.centurion/pages/diagram.html');
  assert.equal(undrawn.failed, false);
  assert.match(undrawn.text, /1 diagram remains as source/);
  assert.match(readFileSync(path.join(own, 'docs', 'diagram.html'), 'utf8'), /<pre class="mermaid">flowchart/);
});

test('Mermaid colours come from classes, not style or classDef', async () => {
  const classes = page('<pre class="mermaid">flowchart LR\n  A[Ping]:::ok --&gt; B[Stop]:::bad\n  class B warn</pre>');
  assert.deepEqual(await messages(classes), []);
  for (const line of ['style A fill:#f00', 'classDef hot fill:#f96', 'linkStyle 0 stroke:red']) {
    const m = await messages(page(`<pre class="mermaid">flowchart LR\n  A --&gt; B\n  ${line}</pre>`));
    assert.ok(m.some((x) => /sets colours by hand.*:::ok/.test(x)), m.join('\n'));
  }
});

test('Cards inside a Choice parse as its content', async () => {
  const html = page(`<c-visual>
<Ask key="cache" title="Where?" recommend="mem">
  <Choice key="mem" title="Memory">
    <Card icon="check" tone="ok" title="Nothing new to run" />
    <Card icon="x" tone="bad" title="A restart drops every token">Each restart.</Card>
  </Choice>
  <Choice key="redis" title="Redis" />
</Ask>
</c-visual>`);
  assert.deepEqual(await messages(html), []);
});

test('data-choice and choice="ask:key" must name a question and option on the page', async () => {
  const ask = '<c-visual><Ask key="alerts" title="Where?"><Choice key="a" title="A" /><Choice key="b" title="B" /></Ask></c-visual>';
  assert.deepEqual(await messages(page(`<div data-choice="alerts:a">A</div><c-visual><Card title="B" choice="alerts:b" /></c-visual>${ask}`)), []);
  const m = await messages(page(`<div data-choice="alerts:c">C</div><div data-choice="other:a">D</div><div data-choice="a">E</div>${ask}`));
  assert.ok(m.some((x) => /has no <Choice key="c">/.test(x)), m.join('\n'));
  assert.ok(m.some((x) => /<Ask key="other">, which this page doesn't have/.test(x)), m.join('\n'));
  assert.ok(m.some((x) => /needs the question and the option/.test(x)), m.join('\n'));
});
