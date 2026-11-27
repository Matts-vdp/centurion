# Decision page

For one or more choices the user has to make: options to compare, open questions before work can go on.

## Opens with

A title that names what is being decided, and one line on why it needs deciding now and what it blocks. The first question follows right away. With several questions, a short list of them first, each with its state (`Open`, `Answered`) and linked to it.

## Body

One `<c-decision>` per question.
- Only what the options don't already say goes above them: the constraint, the one fact that decides it.
- Facts aligned under every option, with the same names in the same order. Costs as visible as benefits.
- Recommend where you can. In the question's `<p>`, one line each: why, what speaks against it, and what would make you choose differently. Don't make options look equal when one is clearly better, and don't invent a weak option to fill a row.
- **Assumptions** your recommendation rests on and you didn't check go right under it, numbered, one line each, so the user can correct one instead of the whole answer.
- Up to about four options. Keep their order across versions and add new ones at the end, so the letters keep their meaning.
- When the options differ in how something works, show it: a sketch per option, or one picture above them all. A small picture of where things go often decides faster than three facts.

## Ends with

Each option ends with what happens after it (a `Then` fact). Below the open questions, a **Settled** list, left out until something is settled: when the user has answered a question, move it there in the next version as one line with the answer, unless the answer needs a follow-up question first. That's your call, not the kit's.

## Pitfalls

- A paragraph of background before the question.
- Facts that differ in name or order between options, so they don't read across.
- The recommendation hidden at the end, or shown as a preselected answer.
- A recommendation with no downside named, or resting on an assumption the page doesn't state.
- Writing an Other field or remark box: the kit adds them.
- Options as columns at panel width with more than two options.

## Visuals that fit

**A flow sketch per option**, when options differ in where something travels. Same three nodes in the same place in every option, only the path changes; the kit tints it in the option's hue.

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

**A shared scale across options**, when they differ by a number (cost, latency, size): one bar per option, all on the same axis, so the difference is seen, not read. Inside an option the bar takes the option's hue from `var(--hue-bg)`; outside the decision, give it `data-option="<key>"`.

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
