// Steps and Linked (docs/visual-blocks-plan.md 3.3): the parser's checks and the renderer's behaviour (on linkedom).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseHTML } from 'linkedom';

const { parseVisual, describeVisualElements } = await import('../src/visual.ts');
const { renderVisual } = await import('../src/visualrender.ts');

const strict = (m) => parseVisual(m).errors.map((e) => `${e.line}: ${e.message}`);
const draw = (markup) => {
  const { document, window } = parseHTML('<!doctype html><html><body></body></html>');
  const fig = renderVisual(markup, { block: true, document });
  document.body.append(fig);
  return { fig, window };
};
const fire = (el, window, type, init = {}) => el.dispatchEvent(Object.assign(new window.Event(type, { bubbles: true, cancelable: true }), init));

const steps = `<Steps>
  <Step>Request arrives</Step>
  <Step>Token is checked</Step>
  <Row arrows>
    <Card step="1" title="Server" />
    <Card step="2" title="Auth" arrow="checks" />
  </Row>
</Steps>`;

const linked = `<Linked>
  <Card link="check" title="Expiry check" />
  <Card link="read" title="Reads the claims" />
  <Code file="src/auth.ts" line="40" links="41=read, 42-43=check">
    export function check(token: string) {
      const claims = verify(token);
      if (claims.exp < now()) {
        return null;
      }
  </Code>
</Linked>`;

// ---------- the parser ----------

test('Steps: captions in order, step numbers on the parts', () => {
  const p = parseVisual(steps);
  assert.deepEqual(p.errors, []);
  const [s] = p.nodes;
  assert.equal(s.type, 'steps');
  assert.deepEqual(s.captions, ['Request arrives', 'Token is checked']);
  assert.deepEqual(s.children[0].children.map((c) => c.step), [1, 2]);
});

test('Steps: a step beyond the captions, outside Steps, or not a number is an error', () => {
  assert.match(strict(steps.replace('step="2"', 'step="3"'))[0], /^6: step="3", but the <Steps> from line 1 has 2 <Step> captions; add a caption/);
  assert.match(strict('<Card step="1" title="A" />')[0], /step only works inside <Steps>/);
  assert.match(strict(steps.replace('step="2"', 'step="two"'))[0], /step="two" must be a step number/);
  assert.match(strict('<Steps><Card step="1" title="A" /></Steps>')[0], /<Steps> has no <Step> captions/);
  assert.match(strict('<Steps><Step>Only a caption</Step></Steps>')[0], /<Steps> has nothing to step through/);
  assert.match(strict('<Card title="A"><Step>x</Step></Card>')[0], /<Step> is a caption: it goes directly inside <Steps>/);
  assert.match(strict('<Steps><Step>a <Card title="x" /></Step><Card title="y" /></Steps>')[0], /<Step> holds its caption's text only/);
  // Items, Code, trees and containers take step too; Bar and Step don't.
  assert.deepEqual(strict('<Steps><Step>a</Step><Step>b</Step><Tree step="1"><Item step="2" title="x" /></Tree><Code step="2">x</Code></Steps>'), []);
  assert.match(strict('<Steps><Step step="1">a</Step><Card title="x" /></Steps>')[0], /<Step> takes no attributes/);
});

test('Steps inside Steps is an error; Steps and Linked may hold each other', () => {
  assert.match(strict(`<Steps><Step>a</Step>${steps}</Steps>`)[0], /<Steps> can't go inside another <Steps> \(line 1\)/);
  assert.deepEqual(strict(`<Linked><Card link="x" title="a" />${steps}<Card link="x" title="b" /></Linked>`), []);
  assert.deepEqual(strict(`<Steps><Step>a</Step><Step>b</Step>${linked.replace('<Card link="check"', '<Card step="2" link="check"')}</Steps>`), []);
});

test('Linked: names on cards and items, named Code lines in the file\'s numbers', () => {
  const p = parseVisual(linked);
  assert.deepEqual(p.errors, []);
  const [l] = p.nodes;
  assert.equal(l.type, 'linked');
  assert.deepEqual(l.children.map((c) => c.name ?? null), ['check', 'read', null]);
  assert.equal(l.children[0].link, undefined, 'a name is not a link a click follows');
  assert.deepEqual(l.children[2].links, [{ line: 41, name: 'read' }, { line: 42, name: 'check' }, { line: 43, name: 'check' }]);
  // Links a click follows still work inside Linked.
  assert.deepEqual(strict('<Linked><Card link="file:a.ts" title="x" /><Item /></Linked>').slice(0, 1), ['1: <Item> goes in a Tree or a Timeline; use a Card here.']);
  const items = parseVisual('<Linked><Tree><Item title="a" link="x" /></Tree><Timeline><Item title="b" when="1" link="x" /></Timeline></Linked>');
  assert.deepEqual(items.errors, []);
  assert.equal(items.nodes[0].children[0].children[0].name, 'x');
});

test('Linked: a name only one part uses, names outside Linked and bad links are errors', () => {
  assert.match(strict(linked.replace('link="read"', 'link="reads"')).join('\n'), /link name "reads" is used by one part only[\s\S]*link name "read" is used by one part only/);
  assert.match(strict('<Card link="check" title="A" />')[0], /link="check" is a name, and names only work inside <Linked>/);
  assert.match(strict('<Code links="1=x">a</Code>')[0], /links only works inside <Linked>/);
  assert.match(strict(linked.replace('links="41=read, 42-43=check"', 'links="read"')).join('\n'), /must name lines like "42=check, 44-45=expiry"/);
  assert.match(strict('<Linked><Card title="a" /><Card title="b" /></Linked>')[0], /<Linked> has no named parts/);
  assert.match(strict(`<Linked><Card link="y" title="a" /><Card link="y" title="b" />${linked}</Linked>`)[0], /<Linked> can't go inside another <Linked>/);
  assert.match(strict('<Linked><Card link="not a name!" title="a" /></Linked>')[0], /or a name \(a short word\) for the parts it lights up with/);
  // Lines outside the excerpt: a warning, dropped.
  const out = parseVisual(linked.replace('42-43=check', '42-43=check, 99=read'));
  assert.deepEqual(out.errors, []);
  assert.match(out.warnings[0].message, /links 99 is outside the code \(lines 40–44\)/);
});

test('when drawing, a step beyond the captions shows at the last step, and nothing is an error', () => {
  const p = parseVisual(steps.replace('step="2"', 'step="9"').replace('<Card step="1"', '<Card step="1" link="lonely"'), { lenient: true });
  assert.deepEqual(p.errors, []);
  assert.equal(p.nodes[0].children[0].children[1].step, 2);
});

test('the components reference lists Steps, Step and Linked, and the attributes they bring', () => {
  const { elements } = describeVisualElements();
  assert.match(elements, /\*\*`<Steps>`\*\* Steps through what it holds/);
  assert.match(elements, /\*\*`<Step>`\*\* A caption in <Steps>/);
  assert.match(elements, /\*\*`<Linked>`\*\* Parts that light up together/);
  assert.match(elements, /`links`: Inside <Linked>: names for lines/);
});

// ---------- the renderer ----------

test('Steps draw the parts ghosted after the current step, one caption, dots, Back and Next', () => {
  const { fig, window } = draw(steps);
  const el = fig.querySelector('.v-steps');
  const [server, auth] = fig.querySelectorAll('.v-card');
  const arrow = fig.querySelector('.v-arrow');
  assert.equal(auth.getAttribute('data-step'), '2');
  assert.equal(arrow.getAttribute('data-step'), '2', 'the arrow into a part shows with it');
  assert.ok(server.hasAttribute('data-current'));
  assert.ok(auth.hasAttribute('data-ghost') && arrow.hasAttribute('data-ghost'));
  const captions = fig.querySelectorAll('.v-step');
  assert.deepEqual([...captions].map((c) => c.hasAttribute('data-on')), [true, false]);
  assert.equal(fig.querySelector('.v-step-count').textContent, '1 of 2');
  const [back, next] = fig.querySelectorAll('.v-step-button');
  assert.equal(back.disabled, true);
  fire(next, window, 'click');
  assert.ok(!auth.hasAttribute('data-ghost') && auth.hasAttribute('data-current'));
  assert.deepEqual([...captions].map((c) => c.hasAttribute('data-on')), [false, true]);
  assert.deepEqual([...fig.querySelectorAll('.v-dots i')].map((d) => d.hasAttribute('data-on')), [true, true]);
  assert.equal(next.textContent, 'Start over');
  fire(next, window, 'click');
  assert.equal(fig.querySelector('.v-step-count').textContent, '1 of 2', 'Start over goes back to the first step');
  // The keyboard: → and ← while focus is inside.
  fire(next, window, 'keydown', { key: 'ArrowRight' });
  assert.equal(fig.querySelector('.v-step-count').textContent, '2 of 2');
  fire(back, window, 'keydown', { key: 'ArrowLeft' });
  assert.equal(fig.querySelector('.v-step-count').textContent, '1 of 2');
  // Show all: nothing ghosted, every caption shown.
  const all = fig.querySelector('.v-steps-all');
  fire(all, window, 'click');
  assert.ok(el.hasAttribute('data-all'));
  assert.equal(fig.querySelectorAll('[data-ghost]').length, 0);
  assert.equal(fig.querySelectorAll('.v-step[data-on]').length, 2);
  assert.equal(all.textContent, 'Step through');
  assert.equal(all.getAttribute('aria-pressed'), 'true');
});

test('Linked parts light up together on hover and focus, within their own block', () => {
  const { fig, window } = draw(`<Column>${linked}<Linked><Card link="check" title="Other block" /><Card link="check" title="Its pair" /></Linked></Column>`);
  const [first, other] = fig.querySelectorAll('.v-linked');
  const card = first.querySelector('[data-link="check"]');
  assert.equal(card.getAttribute('tabindex'), '0', 'reachable by keyboard');
  const lines = first.querySelectorAll('.v-code-line.named');
  assert.deepEqual([...lines].map((l) => `${l.getAttribute('data-i')}=${l.getAttribute('data-link')}`), ['1=read', '2=check', '3=check']);
  assert.equal(lines[0].getAttribute('tabindex'), '0');
  fire(card.querySelector('.v-title'), window, 'mousemove');
  assert.deepEqual([...first.querySelectorAll('[data-hot]')].map((n) => n.getAttribute('data-link')), ['check', 'check', 'check']);
  assert.equal(other.querySelectorAll('[data-hot]').length, 0, 'the other block stays dark');
  fire(first, window, 'mouseleave');
  assert.equal(first.querySelectorAll('[data-hot]').length, 0);
  fire(lines[0], window, 'focusin');
  assert.deepEqual([...first.querySelectorAll('[data-hot]')].map((n) => n.className), ['v-card', 'v-code-line named']);
});
