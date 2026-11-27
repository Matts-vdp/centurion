# Decision

For one or more choices the user has to make: options to compare, open questions before work can go on.

## Opens with

What is being decided, and one line on why it needs deciding now and what it blocks. The first question follows right away.

## Body

Per question:
- Above the options, only what they don't already say: the constraint, the one fact that decides it.
- The options with the same points in the same order under each, costs as visible as benefits, ending with what happens after that choice.
- Recommend where you can, with the reasons and the case against right after, and the assumptions under it.
- When the options differ in how something works, show it: the same picture per option, only the difference changed.
- With more than about four options, group them or split the question.

## Ends with

The question itself, once. When the user has answered, don't ask again: say in one line what was chosen and go on.

## Pitfalls

- A paragraph of background before the question.
- The recommendation hidden at the end, or resting on an assumption you don't state.

## In a reply

The options side by side, each a Card with its points as rows in the same order; the recommended one has `tone="accent"` and a badge. Then the reasons, the case against and the assumptions as short text, and the question last. In a chat, `ask_user` gives the user buttons for it.

```visual id=options
<Row>
  <Card title="A: In memory" badge="Recommended" tone="accent">
    <Card icon="check" tone="ok" title="Nothing new to run" />
    <Card icon="x" tone="bad" title="A restart drops every token" />
    <Card icon="arrow-right" title="Then: a map in auth/cache.ts" />
  </Card>
  <Card title="B: In Redis">
    <Card icon="check" tone="ok" title="Survives restarts, shared by every process" />
    <Card icon="x" tone="bad" title="One more service to run and watch" />
    <Card icon="arrow-right" title="Then: a Redis client in auth" />
  </Card>
</Row>
```

When the options differ in where something travels, one small flow per option, with the same nodes in the same order:

```visual id=path-b
<Row arrows>
  <Card title="App" />
  <Card title="Redis" tone="accent" arrow="every read" />
  <Card title="Auth" arrow="on a miss" />
</Row>
```

## On a page

One `<c-decision>` per question, the reasons in a `dl.c-facts` and the assumptions in an `ol.c-assume` right under it (as in the skeleton). With several questions, a `<c-contents>` first. When the user has answered a question, mark it `settled` in the next version (it becomes one line where it is), unless the answer needs a follow-up question first.

### Visuals that fit

**A flow sketch per option**, when options differ in where something travels: the same nodes in the same place in every option, only the path changes.

```html
<c-sketch><svg viewBox="0 0 200 56" role="img" aria-label="App reads Redis; Auth only on a miss">
  <rect class="s-fill" x="0" y="16" width="52" height="24" rx="5"/>
  <rect class="s-fill" x="74" y="16" width="52" height="24" rx="5"/>
  <rect class="s-line" x="148" y="16" width="52" height="24" rx="5"/>
  <text class="s-text" x="26" y="32" text-anchor="middle">App</text>
  <text class="s-text" x="100" y="32" text-anchor="middle">Redis</text>
  <text class="s-text" x="174" y="32" text-anchor="middle">Auth</text>
  <path class="s-line" d="M52 28H74"/><path class="s-line" d="M126 28H148" stroke-dasharray="3 3"/>
</svg></c-sketch>
```

**A shared scale across options**, when they differ by a number (cost, latency, size): one bar per option on the same axis, in the option's hue (`var(--hue-bg)`, with `data-option` outside the decision).

### Skeleton

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Token cache</title>
<style>
  main { max-width: 760px; margin: 0 auto; display: grid; gap: 56px; }
  header { display: grid; gap: 12px; }
</style>
</head>
<body>
<main>
  <header>
    <h1>One choice before the token fix</h1>
    <p class="c-lede">Why this needs deciding now, and what it blocks.</p>
    <c-contents></c-contents>
  </header>
  <c-decision key="cache" recommend="memory">
    <h2>Where should refreshed tokens be cached?</h2>
    <dl class="c-facts">
      <dt>Why A</dt><dd>One process serves every request, so nothing needs sharing.</dd>
      <dt>Against it</dt><dd>A restart drops every token, and the next requests all refresh at once.</dd>
      <dt>I'd pick B if</dt><dd>You plan to run more than one API process.</dd>
    </dl>
    <ol class="c-assume">
      <li>One API process in production.</li>
      <li>A refresh burst after a restart is acceptable.</li>
    </ol>
    <c-option key="memory" title="In memory">
      <c-fact name="Survives a restart">No</c-fact>
      <c-fact name="Then">What you do next</c-fact>
    </c-option>
    <c-option key="redis" title="In Redis">…same facts…</c-option>
  </c-decision>
  <c-decision key="ttl" settled="hour"><!-- answered in an earlier version: one line -->
    <h2>How long should a cached token live?</h2>
    …
    <c-option key="hour" title="One hour">…</c-option>
  </c-decision>
</main>
</body>
</html>
```
