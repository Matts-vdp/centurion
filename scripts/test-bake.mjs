import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { bakePage, kitDir } = await import('../src/bake.ts');
const repo = path.resolve(import.meta.dirname, '..');

const dir = mkdtempSync(path.join(os.tmpdir(), 'centurion-bake-'));
mkdirSync(path.join(dir, 'src'));
writeFileSync(path.join(dir, 'src', 'a.ts'), 'line one\r\n  function f() {\r\n    return 1 < 2;\r\n  }\r\nlast\r\n');
test.after(() => rmSync(dir, { recursive: true, force: true }));

const bodyOf = (html) => html.slice(html.indexOf('<body>'));
const page = (body, head = '') => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>T</title>
${head}</head>
<body>
${body}
</body>
</html>`;

test('inlines the kit with fonts as data URIs and leaves the bridge out', async () => {
  const head = `<meta name="c-root" content="../..">
<link rel="stylesheet" href="../../kit/page.css">
<link rel="stylesheet" href="own.css">
<script src="../../kit/kit.js"></script>
<script src="../../kit/bridge.js"></script>
<script src="own.js"></script>`;
  const { html, warnings } = await bakePage(page('<p>Hi</p>', head), { root: dir });
  assert.deepEqual(warnings, []);
  const rest = html.replace(/<(style|script) data-c-kit>[\s\S]*?<\/\1>/g, '');
  assert.doesNotMatch(rest, /kit\/(page\.css|kit\.js|bridge\.js)/);
  assert.doesNotMatch(html, /CenturionBridge|centurion-page/);
  assert.doesNotMatch(rest, /name="c-root"/);
  assert.match(html, /href="own\.css"/);
  assert.match(html, /src="own\.js"/);
  assert.match(html, /<meta charset="utf-8">\n<style data-c-kit>/, 'the kit goes right after the charset');
  const style = /<style data-c-kit>([\s\S]*?)<\/style>/.exec(html)[1];
  assert.doesNotMatch(style, /url\(\s*['"]?fonts\//);
  assert.equal([...style.matchAll(/url\(data:font\/woff2;base64,/g)].length, 6);
  const script = /<script data-c-kit>([\s\S]*?)<\/script>/.exec(html)[1];
  assert.match(script, /window\.CenturionKit = Kit/);
  assert.equal(script, `\n${readFileSync(path.join(kitDir, 'kit.js'), 'utf8').replace(/<\/(script)/gi, '<\\/$1')}\n`);
});

test('bakes <c-code> to the lines as they are now', async () => {
  const { html, warnings } = await bakePage(page('<c-code file="src/a.ts" lines="2-4" mark="3" links="2=fn"></c-code>'), { root: dir });
  assert.deepEqual(warnings, []);
  const code = /<c-code[^>]*>([\s\S]*?)<\/c-code>/.exec(bodyOf(html));
  assert.match(code[0], /^<c-code file="src\/a\.ts" lines="2-4" mark="3" links="2=fn" data-baked>/);
  assert.match(code[1], /<code>src\/a\.ts<\/code><span>2–4<\/span>/);
  assert.match(code[1], /<div data-line="2" data-link="fn" tabindex="0"><i>2<\/i><span><span class="hljs-keyword">function<\/span> /, 'dedented, linked, highlighted');
  assert.match(code[1], /<div data-line="3" data-mark><i>3<\/i><span style="--i:2ch">  <span class="hljs-keyword">return<\/span> <span class="hljs-number">1<\/span> &lt; /, 'marked, escaped, indent kept for wrapping');
  assert.doesNotMatch(code[1], /data-line="(1|5)"/);
  assert.doesNotMatch(code[1], /\r/);
});

test('highlights a comment that starts above the excerpt, and leaves unknown languages plain', async () => {
  writeFileSync(path.join(dir, 'src', 'b.ts'), '/**\n * first\n * second\n */\nconst x = 1;\n');
  writeFileSync(path.join(dir, 'src', 'notes.zzz'), 'if <a>\n');
  const { html } = await bakePage(page('<c-code file="src/b.ts" lines="3-5"></c-code><c-code file="src/notes.zzz"></c-code>'), { root: dir });
  assert.match(html, /<i>3<\/i><span style="--i:1ch"><span class="hljs-comment"> \* second<\/span><\/span>/, 'the comment opened on line 1 colours line 3');
  assert.match(html, /<i>4<\/i><span style="--i:1ch"><span class="hljs-comment"> \*\/<\/span><\/span>/);
  assert.match(html, /<i>5<\/i><span><span class="hljs-keyword">const<\/span> x = <span class="hljs-number">1<\/span>;<\/span>/);
  assert.match(html, /<i>1<\/i><span>if &lt;a&gt;<\/span>/);
});

test('highlights pasted code with a language, once, and drops a linked highlighter', async () => {
  const body = '<pre><code class="language-ts">const a = &quot;x&quot;;</code></pre><pre><code>plain &lt;b&gt;</code></pre>' +
    '<pre><span data-link="x">const b = 2;</span></pre>';
  const { html } = await bakePage(page(body, '<script src="../../kit/highlight.js"></script>'), { root: dir });
  assert.match(html, /<pre><code class="language-ts"><span class="hljs-keyword">const<\/span> a = <span class="hljs-string">&quot;x&quot;<\/span>;<\/code><\/pre>/);
  assert.match(html, /<pre><code>plain &lt;b&gt;<\/code><\/pre>/, 'no language, left alone');
  assert.match(html, /<pre><span data-link="x">const b = 2;<\/span><\/pre>/, 'own markup, left alone');
  assert.doesNotMatch(html, /src="[^"]*kit\/highlight\.js"/);
  assert.doesNotMatch(html, /highlight\.js for the page kit|registerLanguage/, 'the highlighter is not in a standalone copy');
  assert.equal((await bakePage(html, { root: dir })).html, html, 'baking again changes nothing');
});

test('clips ranges past the end, reads whole files, and keeps baked excerpts', async () => {
  const { html } = await bakePage(page('<c-code file="src/a.ts" lines="4-40"></c-code><c-code file="src/a.ts"></c-code>'), { root: dir });
  assert.match(html, /<span>4–5<\/span>/);
  assert.match(html, /<span>1–5<\/span>/);
  const again = await bakePage(html, { root: dir });
  assert.equal(again.html, html, 'baking a baked page changes nothing');
  assert.equal([...again.html.matchAll(/<style data-c-kit>/g)].length, 1);
});

test('reports excerpts it cannot read, and stays inside the root', async () => {
  const body = '<c-code file="src/missing.ts" lines="1-2"></c-code><c-code file="../outside.ts"></c-code><c-code lines="1"></c-code>';
  const { html, warnings } = await bakePage(page(body), { root: dir });
  assert.equal(warnings.length, 3);
  assert.match(warnings[0], /src\/missing\.ts.*Not found/);
  assert.match(warnings[1], /\.\.\/outside\.ts.*may not contain/);
  assert.match(warnings[2], /no file attribute/);
  assert.equal([...html.matchAll(/data-error>Could not read/g)].length, 3);
});

test('a custom reader replaces the root', async () => {
  const { html } = await bakePage(page('<c-code file="x.js" lines="2" mark="2"></c-code>'), { readFile: async () => 'a\nb\nc' });
  assert.match(html, /<div data-line="2" data-mark><i>2<\/i><span>b<\/span><\/div>/);
});

test('a page without a head still gets the kit', async () => {
  const { html } = await bakePage('<!doctype html><p>Bare</p>');
  assert.match(html, /^<!doctype html><head>\n<style data-c-kit>/);
});

test('the demo page bakes without warnings', async () => {
  const demo = readFileSync(path.join(repo, 'docs', 'mockups', 'pages', 'kit-demo.html'), 'utf8');
  const { html, warnings } = await bakePage(demo, { root: repo });
  assert.deepEqual(warnings, []);
  assert.equal([...bodyOf(html).matchAll(/<c-code [^>]*data-baked>/g)].length, 3);
  assert.match(bodyOf(html), /<pre><code class="language-ts"><span class="hljs-comment">/, 'pasted code baked with colours');
  assert.ok(bodyOf(html).split('class="hljs-keyword"').length > 10, 'excerpts baked with colours');
  assert.ok(html.length < 400_000, `${html.length} bytes`);
});

test('answers are written into the copy as data, before the kit, and only when there are some', async () => {
  const body = '<c-decision key="cache"><h2>Where?</h2><c-option key="memory" title="Memory"></c-option></c-decision>';
  const answers = [{ key: 'cache', question: 'Where?', choices: [{ key: 'memory', title: 'Memory' }], other: null, remarks: { memory: 'ends </script><script>x()</script> here $& $1' } }];
  const { html } = await bakePage(page(body), { root: dir, answers });
  const data = /<script type="application\/json" data-c-kit data-c-answers>([\s\S]*?)<\/script>/.exec(html);
  assert.deepEqual(JSON.parse(data[1]), answers, 'a remark cannot end the element, and comes back as typed');
  assert.ok(data.index < html.indexOf('window.CenturionKit = Kit'), 'the kit finds it when it starts');
  assert.doesNotMatch(bodyOf(html), /data-c-answers|settled/, 'the page itself is as written: still changeable');
  assert.doesNotMatch((await bakePage(page(body), { root: dir, answers: [] })).html, /<script[^>]*data-c-answers>/);
  assert.equal((await bakePage(html, { root: dir, answers })).html, html, 'baking a copy again changes nothing');
  assert.doesNotMatch((await bakePage(html, { root: dir })).html, /<script[^>]*data-c-answers>/, "another bake doesn't keep old answers");
});
