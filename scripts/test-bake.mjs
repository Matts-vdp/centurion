import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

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

function runKit(html) {
  const { window, document } = parseHTML(html);
  const clipboard = [];
  const context = vm.createContext({ document, Node: window.Node, CustomEvent: window.CustomEvent, Event: window.Event,
    navigator: { clipboard: { writeText: async (text) => clipboard.push(text) } }, setTimeout: () => {} });
  context.window = context;
  context.parent = context;
  for (const script of document.querySelectorAll('script[data-c-kit]:not([type])')) vm.runInContext(script.textContent, context);
  return { document, window, kit: context.CenturionKit, clipboard };
}

test('Mermaid bakes both themes as static SVG and keeps undrawn or edited diagrams as source', async () => {
  const flow = '<pre id="flow" class="mermaid">\nflowchart LR\nA[&quot;A &amp; B&quot;] --&gt; C\n</pre>';
  const sequence = '<pre class=mermaid>sequenceDiagram\nA-&gt;&gt;B: Hi</pre>';
  const source = page(`${flow}\n${sequence}\n${flow.replace('id="flow"', 'id="duplicate"')}`);
  const panel = await bakePage(source, { hosted: true, drawDiagrams: true });
  assert.equal(panel.diagramKeys.length, 3);
  assert.equal(new Set(panel.diagramKeys).size, 3, 'duplicates have their own SVG IDs');
  assert.match(bodyOf(panel.html), /<pre id="flow" class="mermaid" data-c-mermaid-key=/);

  const plain = await bakePage(source);
  assert.equal(plain.undrawnDiagrams, 3);
  assert.ok(bodyOf(plain.html).includes(flow));
  assert.ok(bodyOf(plain.html).includes(sequence));
  assert.doesNotMatch(bodyOf(plain.html), /<svg|data-c-mermaid-key/);

  const diagrams = new Map([[panel.diagramKeys[0], {
    light: '<svg id="light-flow" viewBox="0 0 130 80"><text>Light</text></svg>',
    dark: '<svg id="dark-flow" viewBox="0 0 130 80"><text>Dark</text></svg>',
  }]]);
  const copy = await bakePage(source, { diagrams });
  assert.equal(copy.undrawnDiagrams, 2);
  assert.deepEqual(copy.warnings, []);
  assert.match(bodyOf(copy.html), /<div id="flow" class="mermaid" data-c-mermaid data-note>/);
  assert.match(bodyOf(copy.html), /data-c-mermaid-light style="--natural:130px"><svg id="light-flow"/);
  assert.match(bodyOf(copy.html), /data-c-mermaid-dark style="--natural:130px"><svg id="dark-flow"/);
  assert.match(copy.html, /@media \(prefers-color-scheme: dark\)\s*\{\s*\.c-mermaid-viewport\[data-c-mermaid-light\] \{ display: none; \}/);
  assert.ok(bodyOf(copy.html).includes(sequence));
  assert.doesNotMatch(copy.html, /CenturionBridge|centurion-page/);
  assert.equal((await bakePage(source.replaceAll('A &amp; B', 'A &amp; D'), { diagrams })).undrawnDiagrams, 3);
});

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
  assert.match(bodyOf(html), /<script type="application\/json" data-c-code>\{"code":\{[^\n]+\\u003cspan class=\\"hljs-keyword\\">export/, "the visual's excerpt baked");
  assert.match(bodyOf(html), /<pre><code class="language-ts"><span class="hljs-comment">/, 'pasted code baked with colours');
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

test('<c-visual>: the markup is wrapped, the renderer inlined before the kit, and Code baked with its colours', async () => {
  writeFileSync(path.join(dir, 'src', 'c.ts'), '/*\n * open\n */\nconst x = 1;\n');
  const markup = `
<Column>
  <Card title="A &amp; B" link="file:src/c.ts:4">Says </script> and <!-- this --> as text.</Card>
  <Code file="src/c.ts" line="2">
     * open
     */
  </Code>
</Column>
`;
  const { html, warnings } = await bakePage(page(`<c-visual>${markup}</c-visual><p>After</p>`), { root: dir });
  assert.deepEqual(warnings, []);
  const el = /<c-visual>([\s\S]*?)<\/c-visual>/.exec(bodyOf(html))[1];
  const wrapped = /^<script type="text\/x-visual">([\s\S]*?)<\/script>/.exec(el);
  assert.ok(wrapped, 'the markup sits in a script element, so its tags are not HTML');
  assert.equal(wrapped[1], markup.replace('</script>', String.raw`<\/script>`).replace('<!--', String.raw`<\!--`), 'only what could end the element is escaped');
  const lines = JSON.parse(/<script type="application\/json" data-c-code>([\s\S]*?)<\/script>/.exec(el)[1]).code;
  assert.deepEqual(Object.keys(lines).map((key) => JSON.parse(key)[0]), [4], 'key includes the Code element’s markup line');
  assert.match(Object.values(lines)[0], /^<span class="hljs-comment">\* open<\/span>\n<span class="hljs-comment">\*\/<\/span>$/, 'highlighted with the comment that opens above it, dedented like the excerpt');
  const renderer = html.indexOf('globalThis.CenturionVisual');
  assert.ok(renderer > 0 && renderer < html.indexOf('window.CenturionKit = Kit'), 'the renderer comes before the kit');
  assert.match(bodyOf(html), /<p>After<\/p>/);
  assert.equal((await bakePage(html)).html, html, 'baking again needs no access to the files');
});

test('baked Code on the same markup line and file-backed Image render without any reads', async () => {
  writeFileSync(path.join(dir, 'diagram.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  const source = page('<c-visual><Code lang="ts">const a = 1;</Code><Code lang="ts">return a;</Code><Image src="file:diagram.svg" /></c-visual>');
  const { html, warnings } = await bakePage(source, { root: dir });
  assert.deepEqual(warnings, []);
  assert.doesNotMatch(html, /registerLanguage/);
  const { document } = runKit(html);
  assert.deepEqual([...document.querySelectorAll('.hljs-keyword')].map((node) => node.textContent), ['const', 'return']);
  assert.match(document.querySelector('.v-image img').getAttribute('src'), /^data:image\/svg\+xml;base64,/);
});

test('page Ask restores, changes and copies answers, and contents follow its state', async () => {
  const source = page(`<c-contents></c-contents><h2>Section</h2><c-visual>
<Ask key="cache" title="Where?"><Choice key="mem" title="Memory" /><Choice key="disk" title="Disk" /></Ask>
<Ask key="done" title="Already picked?" settled="one,two"><Choice key="one" title="First" /><Choice key="two" title="Second" /></Ask>
</c-visual>`);
  const saved = [{ key: 'cache', question: 'Where?', choices: [{ key: 'mem', title: 'Memory' }], other: null, remarks: { mem: 'Fast' } }];
  const plain = (value) => JSON.parse(JSON.stringify(value));
  for (const exportAnswers of [undefined, saved]) {
    const { html } = await bakePage(source, { answers: exportAnswers });
    const { document, window, kit, clipboard } = runKit(html);
    const contents = () => [...document.querySelectorAll('c-contents .c-state')].map((n) => n.textContent);
    assert.deepEqual(plain(kit.decisions()), [{ key: 'cache', question: 'Where?' }]);
    assert.deepEqual(contents(), [exportAnswers ? 'Answered' : 'Open', 'Settled']);
    const changes = [];
    kit.onChange((answers) => changes.push(plain(answers)));
    if (!exportAnswers) kit.setAnswers([...saved, { key: 'done', choices: [{ key: 'one', title: 'First' }] }]);
    assert.deepEqual(plain(kit.answers()), saved);
    assert.deepEqual(contents(), ['Answered', 'Settled']);
    assert.equal(changes.length, 0, 'restoration is quiet');
    const [open, settled] = document.querySelectorAll('.v-ask');
    assert.match(settled.textContent, /Settled.*First · Second/);
    assert.equal(settled.querySelector('input'), null);
    const result = open.querySelector('button.v-answer-result');
    assert.equal(result.hidden, true, 'standalone answers start editable');
    const submitted = { cache: JSON.stringify(saved[0]) };
    kit.setSubmittedAnswers(submitted);
    assert.equal(result.hidden, false);
    assert.equal(result.querySelector('.v-answer-summary').textContent, 'Memory — Fast');
    result.click();
    assert.equal(result.hidden, true);
    kit.setSubmittedAnswers(submitted);
    assert.equal(result.hidden, true, 'the same acknowledgement leaves a reopened question open');
    assert.equal(changes.length, 0, 'folding and reopening do not change answers');
    const mem = open.querySelector('input[value="mem"]');
    assert.equal(mem.checked, true);
    assert.equal(open.querySelector('input[aria-label="Remark on Memory"]').value, 'Fast');
    mem.checked = false; // linkedom has no native radio group behavior
    const disk = open.querySelector('input[value="disk"]');
    disk.checked = true;
    disk.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.equal(changes.at(-1)[0].choices[0].key, 'disk');
    kit.setSubmittedAnswers(submitted);
    assert.equal(result.hidden, true, 'an older submission leaves a newer draft open');
    kit.setSubmittedAnswers({ cache: JSON.stringify(kit.answers()[0]) });
    assert.equal(result.hidden, false);
    document.querySelector('.c-bar button').click();
    assert.match(clipboard[0], /Where\?: Disk/);
    assert.doesNotMatch(clipboard[0], /Already picked/);
    kit.setAnswers([]);
    assert.deepEqual(contents(), ['Open', 'Settled']);
  }
});

test('the four legacy tags still render and keep their interactions in a copy', async () => {
  const source = page(`<c-decision key="old"><h2>Where?</h2><c-option key="a" title="Here"></c-option></c-decision>
<c-steps><p data-step="1">First</p><p data-step="2">Second</p><c-step>Start</c-step><c-step>End</c-step></c-steps>
<c-linked><span data-link="a">A</span><c-code file="src/a.ts" lines="2" links="2=a"></c-code></c-linked>`);
  const { document, window, kit } = runKit((await bakePage(source, { root: dir })).html);
  const pick = document.querySelector('c-option[key="a"] input');
  pick.checked = true;
  pick.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(kit.answers()[0].choices[0].title, 'Here');
  const next = [...document.querySelectorAll('c-steps button')].find((b) => b.textContent === 'Next');
  next.click();
  assert.ok(document.querySelector('c-steps [data-step="2"]').hasAttribute('data-current'));
  assert.equal(document.querySelector('c-linked c-code [data-line="2"]').getAttribute('data-link'), 'a');
});

test('a page without <c-visual> gets no renderer, and a linked one is dropped', async () => {
  const { html } = await bakePage(page('<p>Hi</p>', '<script src="../../kit/visual.js"></script>'), { root: dir });
  assert.doesNotMatch(html, /Centurion visual blocks for the page kit|src="[^"]*kit\/visual\.js"/);
});

test('the hosted copy wraps visuals before line marks, so their tags are not marked', async () => {
  const { markLines } = await import('../src/pages.ts');
  const { wrapVisuals } = await import('../src/bake.ts');
  const source = page('<c-visual>\n<Card title="x" />\n</c-visual>');
  const marked = markLines(wrapVisuals(source));
  assert.match(marked, /<c-visual data-c-line="\d+">/);
  assert.match(marked, /<Card title="x" \/>/, 'the markup is untouched');
  assert.equal(wrapVisuals(marked), marked, 'wrapping twice changes nothing');
});
