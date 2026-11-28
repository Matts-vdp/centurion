// The shared renderer of visual blocks (src/visualrender.ts) on a light DOM (linkedom): what it draws, how it
// folds, and that links leave it as events. Its look is checked in the browser; this checks its output.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseHTML } from 'linkedom';

const { renderAsk, renderVisual, codeHtml, defaultLinkInfo, syncVisualQuestions } = await import('../src/visualrender.ts');
const { VISUAL_ICONS } = await import('../src/visual.ts');
const { VISUAL_ICON_SVG } = await import('../src/visualicons.ts');

const dom = () => parseHTML('<!doctype html><html><body></body></html>');
const draw = (markup, options = {}) => {
  const { document, window } = dom();
  const fig = renderVisual(markup, { block: true, document, ...options });
  document.body.append(fig);
  return { fig, document, window };
};
const click = (el, window) => el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
const classes = (fig, sel) => [...fig.querySelectorAll(sel)].map((n) => n.className);

test('inline choices start clear, emit drafts and reflect saved answers in place', () => {
  const events = [];
  let state = { mode: 'open', choices: [], text: '' };
  const { fig, window } = draw('<Ask key="q" title="Which?" recommend="one" multiple><Choice key="one" title="First">Details</Choice><Choice key="two" title="Second" /></Ask>', {
    host: { question: () => state, onEvent: (e) => events.push(e) },
  });
  const [first, second] = fig.querySelectorAll('input[type="checkbox"]');
  assert.equal(first.checked, false);
  assert.equal(second.checked, false);
  assert.equal(first.closest('.v-choice').querySelector('.v-choice-recommend').textContent, 'Recommended');
  second.checked = true;
  second.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.deepEqual(events, [{ type: 'answer', key: 'q', choices: ['two'], text: '', other: false, remarks: {} }]);
  state = { mode: 'answered', choices: ['two'], text: '' };
  syncVisualQuestions(fig);
  assert.equal(fig.querySelector('.v-choices').hidden, true);
  assert.equal(fig.querySelector('.v-answer-summary').textContent, 'Second');
  click(fig.querySelector('button.v-answer-result'), window);
  assert.deepEqual(events[1], { type: 'edit-answer', key: 'q' });
});

test('a checked reply radio clears on a second pointer or Space activation', () => {
  const events = [];
  const { fig, window } = draw('<Ask key="q" title="Which?"><Choice key="one" title="First" /><Choice key="two" title="Second" /></Ask>', {
    host: { question: () => ({ mode: 'open', choices: ['one'], text: '' }), onEvent: (e) => events.push(e) },
  });
  const input = fig.querySelector('input[type="radio"]');
  input.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
  click(input, window);
  assert.equal(input.checked, false);
  assert.deepEqual(events.at(-1).choices, []);
  input.checked = true;
  const space = new window.Event('keydown', { bubbles: true, cancelable: true });
  space.key = ' ';
  input.dispatchEvent(space);
  assert.equal(space.defaultPrevented, true);
  assert.equal(input.checked, false);
  assert.deepEqual(events.at(-1).choices, []);
});

test('Other and per-choice remarks work in replies and appear in the folded answer', () => {
  const events = [];
  let state = { mode: 'open', choices: ['one'], text: '' };
  const { fig, window } = draw('<Ask key="q" title="Which?" multiple><Choice key="one" title="First" /><Choice key="two" title="Second" /></Ask>', {
    host: { question: () => state, onEvent: (e) => events.push(e) },
  });
  const [remark, , other] = fig.querySelectorAll('input[type="text"]');
  const otherPick = other.closest('.v-choice').querySelector('input[type="checkbox"]');
  const toggleOther = (checked) => {
    otherPick.checked = checked;
    otherPick.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  assert.equal(other.parentElement.hidden, true);
  toggleOther(true);
  assert.equal(other.parentElement.hidden, false);
  other.value = 'A third option';
  other.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(events.at(-1).other, true);
  toggleOther(false);
  assert.equal(other.parentElement.hidden, true);
  assert.equal(events.at(-1).other, false);
  toggleOther(true);
  click(fig.querySelector('.v-answer-edit'), window);
  remark.value = 'Only in dev';
  remark.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual(events.at(-1), {
    type: 'answer', key: 'q', choices: ['one'], text: 'A third option', other: true, remarks: { one: 'Only in dev' },
  });

  state = { ...events.at(-1), mode: 'answered' };
  syncVisualQuestions(fig);
  const row = fig.querySelector('.v-answer-result');
  assert.equal(row.dataset.answerState, 'answered');
  assert.match(row.textContent, /Which\?First — Only in dev · Other: A third optionChange/);
  assert.ok(row.querySelector('.lucide-circle-check'));

  state = { mode: 'chat', choices: [], text: '' };
  syncVisualQuestions(fig);
  assert.equal(row.dataset.answerState, 'chat');
  assert.match(row.textContent, /Which\?Answered in the chatAnswer here/);
  assert.ok(row.querySelector('.lucide-message-square'));
});

test('a settled Ask shows its choice title in the shared folded line', () => {
  const { fig } = draw('<Ask key="q" title="Where?" settled="one"><Choice key="one" title="`Here`" /></Ask>', { host: { pageQuestion() {} } });
  const row = fig.querySelector('.v-answer-result');
  assert.equal(row.dataset.answerState, 'settled');
  assert.equal(row.querySelector('.v-state').textContent, 'Settled');
  assert.equal(row.querySelector('.v-answer-question').textContent, 'Where?');
  assert.equal(row.querySelector('.v-answer-summary code').textContent, 'Here');
  assert.equal(row.tagName, 'DIV');
  assert.equal(fig.querySelector('input'), null);
});

test('a text-only tool question keeps its full draft and folds in place', () => {
  const { document, window } = dom();
  const events = [];
  let state = { mode: 'open', choices: [], text: '' };
  const control = renderAsk({ type: 'ask', key: 'why', title: 'Why?', multiple: false, children: [], line: 0 }, {
    document, context: 'Explain the change.', host: { question: () => state, onEvent: (e) => events.push(e) },
  });
  document.body.append(control);
  const text = control.querySelector('textarea');
  assert.equal(control.querySelector('.v-ask-context').textContent, 'Explain the change.');
  assert.equal(control.querySelector('input[type="radio"]'), null);
  text.value = 'First line\nSecond line';
  text.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual(events.at(-1), { type: 'answer', key: 'why', choices: [], text: text.value, other: true, remarks: {} });

  state = { ...events.at(-1), mode: 'answered' };
  syncVisualQuestions(control);
  const answer = control.querySelector('.v-answer-result');
  assert.equal(answer.querySelector('.v-answer-summary').textContent, text.value);
  assert.equal(control.querySelector('.v-ask-context').hidden, true);
  click(answer, window);
  assert.deepEqual(events.at(-1), { type: 'edit-answer', key: 'why' });

  state.mode = 'open';
  syncVisualQuestions(control);
  assert.equal(control.querySelector('textarea'), text);
  assert.equal(control.querySelector('.v-choices').hidden, false);
  state.mode = 'dropped';
  syncVisualQuestions(control);
  assert.equal(control.querySelector('.v-choices').hidden, true);
  assert.equal(answer.hidden, true);
});

test('unlinked cards and items emit chips without taking over linked clicks or folds', () => {
  const events = [];
  const { fig, window } = draw('<Card title="Outer"><Card title="Inner"><More>Details</More></Card></Card><Tree><Item title="Tree leaf" /><Item title="Linked leaf" link="file:leaf.ts" /></Tree><Timeline><Item title="When" /></Timeline>', {
    host: { cardChips: true, onEvent: (e) => events.push(e) },
  });
  const inner = fig.querySelector('.v-item');
  click(inner, window);
  click(inner.querySelector('.v-chip-fold'), window);
  assert.ok(inner.querySelector('.v-more'));
  click(fig.querySelector('.v-tree-title'), window);
  click(fig.querySelector('.v-tl-item .v-title'), window);
  click(fig.querySelectorAll('.v-tree-row')[1], window);
  assert.deepEqual(events, [
    { type: 'chip', title: 'Inner' }, { type: 'chip', title: 'Tree leaf' }, { type: 'chip', title: 'When' }, { type: 'link', link: 'file:leaf.ts' },
  ]);
});

test('every icon the markup may name has its SVG', () => {
  for (const name of VISUAL_ICONS) assert.ok(VISUAL_ICON_SVG[name], name);
  for (const name of ['chevron-right', 'arrow-up-right', 'file-code']) assert.ok(VISUAL_ICON_SVG[name], name);
});

test('cards in an arrowed row: boxes, arrows with labels, icons, tone icons, repo hue, badge and meta', () => {
  const { fig } = draw(`<Row arrows>
  <Card title="Browser" icon="globe" meta="client">Sends the \`token\` header.</Card>
  <Card title="Server" repo="api" badge="Recommended" tone="accent" arrow="forwards" />
  <Card title="Auth" tone="ok" arrow="checks" />
</Row>`);
  assert.equal(fig.className, 'visual bare');
  assert.deepEqual(classes(fig, '.v-flow-row > *'), ['v-flow-cell', 'v-arrow right labelled', 'v-flow-cell', 'v-arrow right labelled', 'v-flow-cell']);
  assert.deepEqual([...fig.querySelectorAll('.v-arrow-label')].map((n) => n.textContent), ['forwards', 'checks']);
  assert.deepEqual(classes(fig, '.v-flow-cell > *'), ['v-card has-icon', 'v-card tone-accent', 'v-card tone-ok has-icon']);
  assert.match(fig.querySelector('.v-card svg').getAttribute('class'), /lucide-globe v-icon/);
  // A tone without an icon gets one, so it never rests on colour alone.
  assert.match(fig.querySelectorAll('.v-card')[2].querySelector('svg').getAttribute('class'), /lucide-circle-check/);
  assert.equal(fig.querySelector('.v-text').innerHTML, 'Sends the <code>token</code> header.');
  const repo = fig.querySelector('.v-repo');
  assert.equal(repo.textContent, 'api');
  assert.match(repo.getAttribute('data-hue'), /^[0-5]$/);
  assert.equal(fig.querySelector('.v-badge').textContent, 'Recommended');
  assert.equal(fig.querySelector('.v-meta').textContent, 'client');
});

test('a branch: a plain row after a sibling in an arrowed column gets a stem and an arrow per child', () => {
  const { fig } = draw(`<Column arrows>
  <Card title="Requests" value="1.2k" change="+3%" tone="ok" />
  <Row>
    <Card title="Hits" value="81%" progress="81" arrow="hit" />
    <Card title="Errors" value="12" arrow="miss" />
  </Row>
</Column>`);
  assert.deepEqual(classes(fig, '.v-column > *'), ['v-card tone-ok value has-icon', 'v-stem', 'v-branch']);
  assert.equal(fig.querySelectorAll('.v-branch-cell > .v-arrow.down').length, 2);
  assert.equal(fig.querySelector('.v-change').textContent, '+3%');
  const bar = fig.querySelector('.v-progress');
  assert.equal(bar.getAttribute('aria-valuenow'), '81');
  assert.equal(bar.firstElementChild.style.getPropertyValue('--p'), '81%');
});

test('cards inside a card: one-line rows, and tiles for those with a body', () => {
  const { fig } = draw(`<Card title="Findings">
  <Card title="Expiry is checked" tone="ok" />
  <Card title="No skew" tone="warn">Fails on a slow clock.</Card>
</Card>`);
  assert.deepEqual(classes(fig, '.v-children > *'), ['v-item tone-ok has-icon', 'v-item v-tile tone-warn has-icon']);
});

test('More opens and closes in place under the title', () => {
  const { fig, window } = draw('<Card title="Server">Routes.<More>Why: `check` reads the token.</More></Card>');
  const head = fig.querySelector('.v-head');
  assert.equal(head.getAttribute('role'), 'button');
  assert.equal(head.getAttribute('aria-expanded'), 'false');
  assert.equal(fig.querySelector('.v-more'), null);
  click(head, window);
  assert.equal(head.getAttribute('aria-expanded'), 'true');
  assert.match(fig.querySelector('.v-chevron').getAttribute('class'), /\bopen\b/);
  assert.equal(fig.querySelector('.v-card > .v-more p').innerHTML, 'Why: <code>check</code> reads the token.');
  click(head, window);
  assert.equal(fig.querySelector('.v-more'), null);
});

test('trees fold, say how many items a folded row hides, and open links on leaves', () => {
  const events = [];
  const { fig, window } = draw(
    `<Tree>
  <Item title="src" icon="folder">
    <Item title="auth.ts" link="file:src/auth.ts:4">the check</Item>
    <Item title="jwt" collapsed><Item title="verify.ts" /><Item title="sign.ts" /></Item>
  </Item>
</Tree>`,
    { host: { onEvent: (e) => (events.push(e), true) } },
  );
  const jwt = [...fig.querySelectorAll('.v-tree-node')].find((n) => n.querySelector('.v-tree-title').textContent === 'jwt');
  const row = jwt.querySelector('.v-tree-row');
  assert.equal(jwt.getAttribute('aria-expanded'), 'false');
  assert.equal(jwt.querySelector('.v-tree-hidden').textContent, '2 items');
  assert.equal(jwt.querySelector('[role="group"]'), null);
  click(row, window);
  assert.equal(jwt.getAttribute('aria-expanded'), 'true');
  assert.equal(jwt.querySelector('.v-tree-hidden'), null);
  assert.equal(jwt.querySelectorAll('[role="group"] > .v-tree-node').length, 2);
  // The leaf with a link: the row opens it, and the location shows on the right.
  const leaf = [...fig.querySelectorAll('.v-tree-row')].find((r) => r.querySelector('.v-tree-title').textContent === 'auth.ts');
  assert.equal(leaf.querySelector('.v-loc').textContent, 'auth.ts:4');
  click(leaf, window);
  assert.deepEqual(events, [{ type: 'link', link: 'file:src/auth.ts:4' }]);
});

test('timelines: when on the left, items after the running one still to come', () => {
  const { fig } = draw('<Timeline><Item title="Issued" when="10:02" tone="ok" /><Item title="Check" when="10:03" tone="running" /><Item title="Ends" when="11:02" /></Timeline>');
  assert.deepEqual(classes(fig, '.v-tl-item'), ['v-tl-item tone-ok', 'v-tl-item tone-running', 'v-tl-item later']);
  assert.equal(fig.querySelector('.v-timeline').style.getPropertyValue('--when'), '6ch');
});

test('bars scale to the largest value and show the unit', () => {
  const { fig } = draw('<Bars unit="ms"><Bar label="a" value="4" /><Bar label="b" value="2" tone="accent" /></Bars>');
  const bars = fig.querySelectorAll('.v-bar');
  assert.equal(bars[0].style.getPropertyValue('--f'), '1');
  assert.equal(bars[1].style.getPropertyValue('--f'), '0.5');
  assert.equal(bars[1].className, 'v-bar tone-accent');
  assert.equal(bars[1].querySelector('.v-bar-value').textContent, '2 ms');
});

test('links leave the renderer as events; the host says how they read', () => {
  const events = [];
  const host = {
    describeLink: (link) => (link === 'expert:ghost' ? null : defaultLinkInfo(link)),
    onEvent: (e) => {
      events.push(e.link);
      return !e.link.startsWith('http');
    },
  };
  const { fig, window } = draw(
    `<Column>
  <Card title="File" link="file:src/a.ts:3" />
  <Card title="Expert" link="expert:auth" />
  <Card title="Ghost" link="expert:ghost" />
  <Card title="Web" link="https://example.com/x" />
</Column>`,
    { host },
  );
  const links = fig.querySelectorAll('.v-link');
  assert.equal(links.length, 3, 'an expert the host does not know is plain text');
  assert.equal(links[0].tagName, 'BUTTON');
  assert.equal(links[0].getAttribute('title'), 'src/a.ts:3');
  assert.equal(links[2].tagName, 'A');
  assert.equal(links[2].getAttribute('href'), 'https://example.com/x');
  assert.equal(links[2].getAttribute('target'), '_blank');
  for (const l of links) click(l, window);
  assert.deepEqual(events, ['file:src/a.ts:3', 'expert:auth', 'https://example.com/x']);
  // A web link the host doesn't handle keeps its own navigation; one it handles doesn't.
  const web = new window.Event('click', { bubbles: true, cancelable: true });
  links[2].dispatchEvent(web);
  assert.equal(web.defaultPrevented, false);
  const file = new window.Event('click', { bubbles: true, cancelable: true });
  links[0].dispatchEvent(file);
});

const excerpt = `<Code file="src/auth.ts" line="4" mark="7-8">
  export function check(token: string): string | null {
    const claims = verify(token);
    if (!claims) return null;
    if (claims.exp < Date.now() / 1000) {
      return null; // expired
    }
    return claims.sub;
</Code>`;
const authFile = `import { verify } from './jwt';

/* Checks a session token
export function check(token: string): string | null {
  const claims = verify(token);
  if (!claims) return null;
  if (claims.exp < Date.now() / 1000) {
    return null; // expired
  }
  return claims.sub;
}
`;

test('code: the file name opens it at the first mark, numbers from the file, marked lines tinted', () => {
  const events = [];
  const { fig, window } = draw(excerpt, { host: { onEvent: (e) => (events.push(e.link), true) } });
  const head = fig.querySelector('.v-code-head');
  assert.equal(head.textContent, 'auth.ts:4');
  click(head, window);
  assert.deepEqual(events, ['file:src/auth.ts:7']);
  assert.equal(fig.querySelector('.v-code-gutter').textContent, '4\n5\n6\n7\n8\n9\n10');
  assert.deepEqual([...fig.querySelectorAll('.v-code-line')].map((l) => l.style.top), ['calc(6px + 3 * 1.6em)', 'calc(6px + 4 * 1.6em)']);
  assert.equal(fig.querySelector('.v-code-text').textContent.split('\n')[0], 'export function check(token: string): string | null {');
});

test('code is highlighted by the host, in context once the file is read; baked lines win', async () => {
  // A stand-in highlighter: wraps each line, and marks lines inside a /* comment.
  const highlight = (text) => {
    let inComment = false;
    return text
      .split('\n')
      .map((l) => {
        if (l.includes('/*')) inComment = true;
        const out = inComment ? `<span class="hljs-comment">${l}</span>` : `<span>${l}</span>`;
        if (l.includes('*/')) inComment = false;
        return out;
      })
      .join('\n');
  };
  const { fig } = draw(excerpt, { host: { highlight, loadFile: async () => authFile } });
  const text = fig.querySelector('.v-code-text');
  assert.equal(text.className, 'v-code-text hljs');
  assert.doesNotMatch(text.innerHTML, /hljs-comment/, 'the excerpt alone: no comment');
  await new Promise((r) => setTimeout(r, 0));
  assert.match(text.innerHTML, /^<span class="hljs-comment">export function check/, 'in context: the unclosed comment above colours it');

  const { fig: baked } = draw(excerpt, { host: { highlight, codeHtml: () => '<b>baked</b>' } });
  assert.equal(baked.querySelector('.v-code-text').innerHTML, '<b>baked</b>');
});

test('codeHtml uses the file only when it still has the excerpt at its line', () => {
  const highlight = (text) => text.replace(/^(.*)$/gm, '<i>$1</i>');
  const code = { type: 'code', code: 'a\n  b', start: 2, file: 'x.ts', mark: [], line: 1 };
  // In context: the file is highlighted whole, then the excerpt's lines are cut out and dedented.
  assert.equal(codeHtml(code, highlight, 'zero\n  a\n    b\n'), '<i>a</i>\n<i>  b</i>');
  // The file changed: the excerpt alone.
  assert.equal(codeHtml(code, highlight, 'zero\nchanged\n'), '<i>a</i>\n<i>  b</i>');
  assert.equal(codeHtml({ ...code, lang: 'diff' }, highlight, null), null);
  assert.equal(codeHtml(code, undefined, null), null);
});

test('images come from the host; without a URL they say they can\'t be shown', async () => {
  const { fig } = draw('<Image src="file:shots/a.png" caption="The panel" />', { host: { imageUrl: async () => '/raw/a.png' } });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(fig.querySelector('.v-image-frame img').getAttribute('src'), '/raw/a.png');
  assert.equal(fig.querySelector('.v-image figcaption').textContent, 'The panel');
  const { fig: none } = draw('<Image src="file:shots/a.png" />');
  assert.equal(none.querySelector('.v-image-missing').textContent, "shots/a.png can't be shown.");
});

test('broken blocks: Drawing… while the turn runs, then what can be drawn with the Source toggle', () => {
  const broken = '<Column><Card title="Fine" /><Frobnicate /></Column>';
  assert.equal(draw(broken, { live: true }).fig.textContent, 'Drawing…');
  const { fig, window } = draw(broken);
  assert.equal(fig.className, 'visual');
  assert.equal(fig.querySelector('.visual-head .visual-broken').textContent, "Couldn't draw part of this");
  assert.match(fig.querySelector('.visual-head .visual-broken').getAttribute('title'), /Frobnicate/);
  const toggle = fig.querySelector('.visual-toggle');
  assert.equal(toggle.className, 'visual-toggle shown');
  click(toggle, window);
  assert.equal(toggle.textContent, 'Visual');
  assert.equal(fig.querySelector('.visual-source').textContent, broken);
  assert.equal(fig.querySelector('.visual-body'), null);
  click(toggle, window);
  assert.ok(fig.querySelector('.visual-body'));
  // An old show_visual call (not a block) with errors shows only its source.
  const { document } = dom();
  const old = renderVisual('<Card title="x" colour="red" />', { title: 'Old', document });
  assert.match(old.textContent, /could not be drawn/);
  assert.equal(old.querySelector('.visual-title').textContent, 'Old');
});

test('State draws a dot-and-word span: on its own, in running text, and in a tree note', () => {
  const { fig } = draw('<Card title="API">The check is <State state="failed">red</State> since the `retry`.</Card>\n<State state="waiting" />\n<Tree><Item title="T1">Tests <State state="done">green</State></Item></Tree>');
  const text = fig.querySelector('.v-card > .v-text');
  assert.equal(text.innerHTML, 'The check is <span data-state="failed" class="v-state">red</span> since the <code>retry</code>.');
  const alone = fig.querySelector('.visual-body > .v-state');
  assert.deepEqual([alone.getAttribute('data-state'), alone.textContent], ['waiting', 'Needs you']);
  assert.equal(fig.querySelector('.v-tree-note .v-state').textContent, 'green');
  assert.ok(fig.querySelector('.visual-toggle'));
});

test('a block of States only is a bare line of them, so a page can set it in its own HTML', () => {
  const { fig } = draw('<State state="done">Merged</State><State state="running" />');
  assert.equal(fig.tagName, 'SPAN');
  assert.equal(fig.className, 'visual states');
  assert.deepEqual([...fig.children].map((n) => [n.className, n.getAttribute('data-state'), n.textContent]),
    [['v-state', 'done', 'Merged'], ['v-state', 'running', 'Running']]);
  assert.equal(fig.querySelector('button'), null, 'no Source toggle');
  // A broken one is a figure again, with its Source toggle.
  assert.ok(draw('<State state="done" /><Frobnicate />').fig.querySelector('.visual-toggle'));
});

test('Assumes draws a labelled numbered list', () => {
  const { fig } = draw('<Assumes><Assume>One `API` process.</Assume><Assume>Retries are <State state="done">off</State>.</Assume></Assumes>');
  const box = fig.querySelector('.v-assumes');
  const label = box.querySelector('.v-assumes-label');
  assert.equal(label.textContent, 'Assumes');
  const list = box.querySelector('ol');
  assert.equal(list.getAttribute('aria-labelledby'), label.id);
  assert.deepEqual([...list.querySelectorAll('li')].map((li) => li.textContent), ['One API process.', 'Retries are off.']);
  assert.equal(list.querySelector('li code').textContent, 'API');
  assert.equal(list.querySelector('li .v-state').getAttribute('data-state'), 'done');
});

test('a settled Ask uses the State component', () => {
  const { document } = dom();
  const fig = renderVisual('<Ask key="q" title="Which?" settled="a"><Choice key="a" title="First" /></Ask>',
    { block: true, document, host: { pageQuestion() {} } });
  const state = fig.querySelector('.v-answer-result .v-state');
  assert.deepEqual([state.getAttribute('data-state'), state.textContent], ['done', 'Settled']);
});

test('choice="key": the element is the option, and the Ask draws no row for it until it is picked', () => {
  const events = [];
  let state = { mode: 'open', choices: [], text: '' };
  const { fig, window } = draw(`<Row>
  <Card title="In memory" choice="memory"><Card icon="check" tone="ok" title="Nothing new to run" /></Card>
  <Card title="In Redis" choice="redis" />
</Row>
<Ask key="cache" title="Where?" recommend="redis"><Choice key="memory" title="In memory" /><Choice key="redis" title="In Redis" /></Ask>`, {
    host: { question: () => state, onEvent: (e) => events.push(e), cardChips: true },
  });
  const [memory, redis] = fig.querySelectorAll('[data-choice]');
  assert.equal(memory.getAttribute('data-choice'), 'cache:memory');
  assert.ok(memory.classList.contains('v-option'));
  assert.equal(memory.getAttribute('role'), 'radio');
  assert.equal(memory.querySelector('.v-option-mark').textContent, 'A');
  assert.equal(redis.querySelector('.v-option-mark').textContent, 'BRecommended');
  assert.deepEqual(classes(fig, '.v-choice').slice(0, 2), ['v-choice linked', 'v-choice linked']);
  assert.equal(fig.querySelector('.v-ask-hint').hidden, false);
  assert.equal(fig.querySelector('.v-ask-hint').textContent, 'Pick one of the options marked A–B.');
  // A click inside the option picks it, and is not a card chip.
  click(memory.querySelector('.v-item'), window);
  assert.deepEqual(events, [{ type: 'answer', key: 'cache', choices: ['memory'], text: '', other: false, remarks: {} }]);
  state = { mode: 'open', choices: ['memory'], text: '' };
  syncVisualQuestions(fig);
  assert.ok(memory.classList.contains('selected'));
  assert.equal(memory.getAttribute('aria-checked'), 'true');
  assert.ok(fig.querySelectorAll('.v-choice')[0].classList.contains('selected'));
  // A second click clears a single choice.
  click(memory, window);
  assert.deepEqual(events.at(-1).choices, []);
});

test('choice="…" is checked against the visual\'s Asks', async () => {
  const { parseVisual } = await import('../src/visual.ts');
  const errors = (markup, options) => parseVisual(markup, options).errors.map((e) => e.message);
  const ask = '<Ask key="cache" title="Where?"><Choice key="memory" title="In memory" /></Ask>';
  assert.deepEqual(errors(`<Card title="x" choice="memory" />${ask}`), []);
  assert.deepEqual(errors(`<Card title="x" choice="cache:memory" />${ask}`), []);
  assert.match(errors(`<Card title="x" choice="disk" />${ask}`)[0], /has no <Choice key="disk">/);
  assert.match(errors('<Card title="x" choice="memory" />')[0], /needs its <Ask> in the same visual/);
  assert.match(errors(`<Card title="x" choice="memory" />${ask}${ask.replace('cache', 'other')}`)[0], /name the question/);
  assert.match(errors('<Card title="x" choice="other:memory" />')[0], /no <Ask key="other">/);
  assert.deepEqual(errors('<Card title="x" choice="other:memory" />', { page: true }), []);
  assert.match(errors(`<Ask key="cache" title="Where?"><Choice key="memory" title="M"><Card title="y" choice="memory" /></Choice></Ask>`)[0], /inside a <Choice>/);
});
