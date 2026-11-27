# Decision page

For one or more choices the user has to make: options to compare, open questions before work can go on.

## Opens with

A title that names what is being decided, and one line on why it needs deciding now and what it blocks. The first question follows right away. With several questions, a short list of them first, each with its state (`Open`, `Answered`).

## Body

One `<c-decision>` per question.
- Only what the options don't already say goes above them: the constraint, the one fact that decides it.
- Facts aligned under every option, with the same names in the same order. Costs as visible as benefits.
- Recommend where you can, and say why in a sentence. Don't make options look equal when one is clearly better, and don't invent a weak option to fill a row.
- When the options differ in how something works, show it: a sketch per option, or one picture above them all. A small picture of where things go often decides faster than three facts.

## Ends with

Each option ends with what happens after it (a `Then` fact). Below the open questions, a **Settled** list, left out until something is settled: when the user has answered a question, move it there in the next version as one line with the answer, unless the answer needs a follow-up question first. That's your call, not the kit's.

## Pitfalls

- A paragraph of background before the question.
- Facts that differ in name or order between options, so they don't read across.
- The recommendation hidden at the end, or shown as a preselected answer.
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

**A shared scale across options**, when they differ by a number (cost, latency, size): one bar per option inside a fact, all on the same axis, so the difference is seen, not read.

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
