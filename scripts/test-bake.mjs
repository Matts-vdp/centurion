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

const bakedData = (html) => JSON.parse(/<script type="application\/json" data-c-code>([\s\S]*?)<\/script>/.exec(bodyOf(html))[1]);

test('leaves Code in an unknown language, or of a file that changed, to what the page says', async () => {
  writeFileSync(path.join(dir, 'src', 'notes.zzz'), 'if <a>\n');
  const { html, warnings } = await bakePage(page('<c-visual><Code file="src/notes.zzz" line="1">if <a></Code><Code file="src/a.ts" line="1">const gone = 1;</Code></c-visual>'), { root: dir });
  assert.deepEqual(warnings, []);
  const lines = Object.values(bakedData(html).code);
  assert.equal(lines.length, 1, 'no colours for an unknown language');
  assert.match(lines[0], /<span class="hljs-keyword">const<\/span> gone/, 'the excerpt as written');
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

test('reports files it cannot read, and stays inside the root', async () => {
  const body = '<c-visual><Code file="src/missing.ts" line="1">a</Code><Code file="../outside.ts" line="1">b</Code><Image src="file:../outside.png" /></c-visual>';
  const { html, warnings } = await bakePage(page(body), { root: dir });
  assert.equal(warnings.length, 3, JSON.stringify(warnings));
  assert.match(warnings[0], /src\/missing\.ts.*Not found/);
  assert.match(warnings[1], /\.\.\/outside\.ts.*may not contain/);
  assert.match(warnings[2], /\.\.\/outside\.png/);
  assert.deepEqual(bakedData(html).images, {});
});

test('a custom reader replaces the root', async () => {
  const read = [];
  const { warnings } = await bakePage(page('<c-visual><Code file="x.js" line="2">b</Code></c-visual>'), { readFile: async (file) => { read.push(file); return 'a\nb\nc'; } });
  assert.deepEqual(warnings, []);
  assert.deepEqual(read, ['x.js']);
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
  const body = '<c-visual><Ask key="cache" title="Where?"><Choice key="memory" title="Memory" /></Ask></c-visual>';
  const answers = [{ key: 'cache', question: 'Where?', choices: [{ key: 'memory', title: 'Memory' }], other: null, remarks: { memory: 'ends </script><script>x()</script> here $& $1' } }];
  const { html } = await bakePage(page(body), { root: dir, answers });
  const data = /<script type="application\/json" data-c-kit data-c-answers>([\s\S]*?)<\/script>/.exec(html);
  assert.deepEqual(JSON.parse(data[1]), answers, 'a remark cannot end the element, and comes back as typed');
  assert.ok(data.index < html.indexOf('window.CenturionKit = Kit'), 'the kit finds it when it starts');
  assert.doesNotMatch(bodyOf(html), /data-c-answers|settled=/, 'the page itself is as written: still changeable');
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
    const contents = () => [...document.querySelectorAll('c-contents .v-state')].map((n) => n.textContent);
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

test('State and Assumes draw in a copy; a table cell can hold a State, and the old tags stay inert', async () => {
  const source = page(`<h1>Round</h1><p>Two of three tracks are done.</p>
<table><tbody><tr><th>auth</th><td><c-visual><State state="done">Merged</State></c-visual></td></tr></tbody></table>
<c-visual><Assumes><Assume>One API process.</Assume></Assumes></c-visual>
<c-decision key="old"><h2>Where?</h2><c-option key="a" title="Here"></c-option></c-decision><c-code file="src/a.ts"></c-code>`);
  const { html, warnings } = await bakePage(source, { root: dir });
  assert.deepEqual(warnings, []);
  assert.match(bodyOf(html), /<c-code file="src\/a\.ts"><\/c-code>/, 'left as written');
  const { document, kit } = runKit(html);
  const state = document.querySelector('td c-visual > .visual.states > .v-state');
  assert.deepEqual([state.getAttribute('data-state'), state.textContent], ['done', 'Merged']);
  assert.equal(document.querySelector('td button'), null);
  assert.deepEqual([...document.querySelectorAll('.v-assumes li')].map((li) => li.textContent), ['One API process.']);
  assert.equal(document.querySelector('c-decision input'), null);
  assert.deepEqual(JSON.parse(JSON.stringify(kit.decisions())), []);
  const css = document.querySelector('style[data-c-visual]').textContent;
  assert.match(css, /\.v-state::before/);
  assert.match(css, /c-visual:has\(> \.visual\.states\) \{\s*display: inline;/);
});

test('page.css styles plain HTML without kit classes, with the lede after the h1', async () => {
  const css = readFileSync(path.join(kitDir, 'page.css'), 'utf8');
  assert.doesNotMatch(css, /c-(lede|facts|risks|compare|assume|state|decision|option|fact|sketch|steps?|linked|code)\b/);
  assert.match(css, /:where\(html:not\(\[data-c-embed\]\)\) h1 \+ p \{ font-size: 18px;/);
  for (const selector of ['table {', 'ins {', 'del {', 'dl {', 'dt {', 'dd {', 'ul, ol {', 'blockquote {', 'figure {', 'figcaption:where']) {
    assert.ok(css.includes(selector), selector);
  }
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
