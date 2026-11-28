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

Show the options side by side when their trade-offs compare at a glance. Use the same points in the same order. Put the reasons, the case against and the assumptions where the reader needs them, then place the question beside the comparison.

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

{{replyQuestions}}

## On a page

Put one `Ask` inside `<c-visual>` per question, with the reasons and assumptions nearby. With several questions, a `<c-contents>` first. When the user has answered a question, mark it `settled` in the next version (it becomes one line where it is), unless the answer needs a follow-up question first.

### Visuals that fit

Use a small Row inside each Choice if the options differ in where something travels. Keep the same sequence of nodes in each option and label the edges that differ. Hand-draw an SVG if the comparison needs the same parts at the same coordinates. Use Mermaid in `<pre class="mermaid">` for a larger flow with loops or a sequence that needs its own layout. Use Bars on one scale above the Ask if the options differ in cost, latency or size.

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
  <dl class="c-facts">
    <dt>Why A</dt><dd>One process serves every request, so nothing needs sharing.</dd>
    <dt>Against it</dt><dd>A restart drops every token.</dd>
  </dl>
  <ol class="c-assume"><li>One API process in production.</li></ol>
  <c-visual>
    <Ask key="cache" title="Where should refreshed tokens be cached?" recommend="memory">
      <Choice key="memory" title="In memory">A restart drops the tokens. Add a map to the API.</Choice>
      <Choice key="redis" title="In Redis">The tokens survive restarts. Add a Redis client.</Choice>
    </Ask>
    <Ask key="ttl" title="How long should a cached token live?" settled="hour">
      <Choice key="hour" title="One hour" />
    </Ask>
  </c-visual>
</main>
</body>
</html>
```
