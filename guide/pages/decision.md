# Decision page

For one or more choices the user has to make: options to compare, open questions before work can go on.

## Opens with

A title that names what is being decided, and one line on why it needs deciding now and what it blocks. The first question follows right away; with several, list them first, each with its state, linked to it.

## Body

One `<c-decision>` per question.
- Above the options, only what they don't already say: the constraint, the one fact that decides it.
- Recommend where you can, with the reasons in the question's `<p>` or a short list (as in the skeleton) and the assumptions right under it. Don't make options look equal when one is clearly better, and don't invent a weak option to fill a row.
- When the options differ in how something works, show it: a sketch per option, or one picture above them all.

## Ends with

A **Settled** list below the open questions, left out until something is settled. When the user has answered a question, move it there in the next version as one line with the answer, unless the answer needs a follow-up question first.

## Pitfalls

- A paragraph of background before the question.
- The recommendation hidden at the end, or resting on an assumption the page doesn't state.

## Visuals that fit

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

## Skeleton

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Token cache</title>
<style>
  main { max-width: 760px; margin: 0 auto; display: grid; gap: 56px; }
  .lede { margin-top: 8px; color: var(--text-2); max-width: 62ch; }
  .why { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 16px; margin: 0; max-width: 68ch; }
  .why dt { color: var(--text-3); }
  .why dd { margin: 0; }
  .assume { margin: 0; padding-left: 20px; font-size: 13.5px; color: var(--text-2); max-width: 68ch; }
  .settled ul { margin: 8px 0 0; padding-left: 20px; color: var(--text-2); }
</style>
</head>
<body>
<main>
  <header>
    <h1>One choice before the token fix</h1>
    <p class="lede">Why this needs deciding now, and what it blocks.</p>
  </header>
  <c-decision key="cache" recommend="memory">
    <h2>Where should refreshed tokens be cached?</h2>
    <dl class="why">
      <dt>Why A</dt><dd>One process serves every request, so nothing needs sharing.</dd>
      <dt>Against it</dt><dd>A restart drops every token, and the next requests all refresh at once.</dd>
      <dt>I'd pick B if</dt><dd>You plan to run more than one API process.</dd>
    </dl>
    <ol class="assume">
      <li>Assumes one API process in production.</li>
      <li>Assumes a refresh burst after a restart is acceptable.</li>
    </ol>
    <c-option key="memory" title="In memory">
      <c-fact name="Survives a restart">No</c-fact>
      <c-fact name="Then">What you do next</c-fact>
    </c-option>
    <c-option key="redis" title="In Redis">…same facts…</c-option>
  </c-decision>
  <section class="settled"><h2>Settled</h2><ul><li>…</li></ul></section>
</main>
</body>
</html>
```
