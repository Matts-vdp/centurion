# Plan page

For work the user should approve before it starts: a feature, a refactor, a change across repos.

## Opens with

The goal and the change, one sentence each: what will be true afterwards, and what you will do to get there. Then the **assumptions** the plan rests on, numbered, one line each: what you believe about the code, the users or the constraints and didn't check. They come before the steps, so the user can correct one before reading the rest ("2 is wrong: …"). Then, if anything needs the user before work can start, say so in one line. A plan longer than two screens lists its sections after that.

## Body

- **What changes**, drawn: the structure before and after, or a tree of what is touched. The reader should see the size of the change before reading any step.
- **Steps as a real sequence,** numbered because their order matters. Each step is one line: what it does, where (files, or the repo with `data-repo` so it has the hue the app shows), and how you'll know it's done. Mark which steps can run at the same time and which wait for another.
- Only the detail a reviewer needs to approve. Implementation notes go in a closed `<details>` under their step.

## Ends with

- **Risks**, each in one row with what you would do about it. A risk without a response is a question: ask it.
- **Open questions** as `<c-decision>` blocks, each option saying what it changes in the plan.
- What is deliberately left out, in one line.

## Pitfalls

- Steps that are really topics ("Testing", "Docs"). A step is something done, with an end.
- A wall of steps: more than about 7 gets grouped into phases.
- Risks listed without consequences or responses.
- Restating the goal in a summary at the end.
- Assumptions hidden inside steps or risks, where the user can't answer them one by one.
- Numbering things that have no order.

## Visuals that fit

**Before and after, side by side.** Draw both with the same layout so only the difference stands out; outline new parts in the accent, draw removed parts dashed. The pair stacks in a narrow panel.

```html
<figure class="ba">
  <svg viewBox="0 0 280 120" role="img" aria-label="Before: the UI and pages share one origin">…</svg>
  <svg viewBox="0 0 280 120" role="img" aria-label="After: pages get their own origin">
    …<rect class="new" x="160" y="60" width="96" height="32" rx="6"/>…
  </svg>
  <figcaption>Pages move to a second origin; the API stays where it is.</figcaption>
</figure>
<style>
  .ba { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px 24px; margin: 0; }
  .ba figcaption { grid-column: 1 / -1; font-size: 13.5px; color: var(--text-3); }
  .ba svg { width: 100%; height: auto; }
  .ba .new { fill: var(--accent-soft); stroke: var(--accent-line); }
  .ba .gone { fill: none; stroke: var(--text-3); stroke-dasharray: 4 3; }
</style>
```

**A tree of what is touched**, when the change is spread over files. Quiet git letters, not colours, and a few words per file on why.

```html
<ul class="tree">
  <li><code>src/</code><ul>
    <li><i>A</i><code>pages.ts</code> serves pages on a second origin</li>
    <li><i>M</i><code>display.ts</code> adds <code>show_page</code></li></ul></li>
</ul>
<style>
  .tree, .tree ul { list-style: none; margin: 0; padding-left: 20px; }
  .tree i { font: 12.5px var(--mono); font-style: normal; color: var(--text-3); margin-right: 8px; }
</style>
```

## Skeleton

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Pages beside the chat</title>
<style>
  main { max-width: 760px; margin: 0 auto; display: grid; gap: 56px; }
  section { display: grid; gap: 16px; }
  .goal { max-width: 62ch; margin-top: 8px; } .goal b { font-weight: 500; margin-right: 8px; }
  .assume { margin: 16px 0 0; padding-left: 20px; display: grid; gap: 4px; max-width: 68ch; }
  .assume-label { margin-top: 16px; font-size: 13.5px; color: var(--text-2); }
  .repo { color: var(--hue-fg); font-weight: 500; }
  .steps { margin: 0; padding-left: 24px; display: grid; gap: 12px; }
  .steps small, .risks dd { color: var(--text-2); }
  .risks { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px 24px; margin: 0; }
</style>
</head>
<body>
<main>
  <header><h1>Pages beside the chat</h1>
    <p class="goal"><b>Goal</b>What is true afterwards.</p>
    <p class="goal"><b>Change</b>What you will do.</p>
    <p class="assume-label">This plan assumes</p>
    <ol class="assume"><li>Something you believe and didn't check, in one line.</li></ol></header>
  <!-- Headings are claims: what the section shows, not its topic. Risks is a fixed list and keeps its label. -->
  <section><h2>Pages get their own origin; the API stays put</h2><!-- before/after or a tree --></section>
  <section><h2>Five steps; 2 and 3 can run at the same time</h2><ol class="steps">
    <li><b>Tool and checks</b> in <code>src/display.ts</code> of <span class="repo" data-repo="centurion">centurion</span><br><small>Done when the checks catch a boxed paragraph</small></li>
  </ol></section>
  <section><h2>Risks</h2><dl class="risks"><dt>The risk</dt><dd>What we'd do</dd></dl></section>
  <c-decision key="first-step" recommend="a">…</c-decision>
</main>
</body>
</html>
```
