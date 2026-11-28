# Plan

For work the user should approve before it starts: a feature, a refactor, a change across repos.

## Opens with

The goal and the change, one sentence each: what will be true afterwards, and what you will do to get there. Then the assumptions, before the steps, so the user can correct one before reading on. Then, if anything needs the user before work can start, one line.

## Body

- **What changes, drawn:** the structure before and after, or a tree of what is touched, so the reader sees the size of the change before any step.
- **Numbered steps,** one line each: what it does, where (files, or the repo), and how you'll know it's done. Mark which can run at the same time and which wait. Over about 7 steps, group them into phases.
- Only the detail a reviewer needs to approve; implementation notes stay folded under their step.

## Ends with

- **Risks,** each with what you would do about it. A risk without a response is a question: ask it.
- **Open questions,** each option saying what it changes in the plan.
- What is deliberately left out, in one line.

## Pitfalls

- Steps that are topics ("Testing", "Docs"). A step is something done, with an end.
- Assumptions hidden inside steps or risks, where the user can't answer them one by one.

## In a reply

A tree of what is touched, new parts in the accent, with a few words per file:

```visual id=touched
<Tree>
  <Item icon="folder" title="src/">
    <Item icon="file-code" title="pages.ts" tone="accent" meta="new">Serves pages on a second origin</Item>
    <Item icon="file-code" title="display.ts" meta="changed">Adds show_page</Item>
  </Item>
</Tree>
```

The steps as a Timeline, one line each, with where and when it's done in the note; the step in progress `tone="running"`:

```visual id=steps
<Timeline>
  <Item when="1" title="Tool and checks" note="src/display.ts · done when the checks catch a boxed paragraph" />
  <Item when="2" title="The Page panel" note="ui/src/PagePanel.tsx · can run with 3" />
  <Item when="3" title="Composer chips" note="ui/src/Composer.tsx · can run with 2" />
</Timeline>
```

Before and after side by side, when the structure changes:

```visual id=origins
<Row>
  <Card title="Before">
    <Card icon="server" title="UI and pages on one origin" />
  </Card>
  <Card title="After" tone="accent">
    <Card icon="server" title="UI on its origin" />
    <Card icon="globe" title="Pages on a second origin" />
  </Card>
</Row>
```

{{replyQuestions}}

## On a page

Steps as an `ol`, risks in a `dl.c-risks`, open questions as Ask in `<c-visual>`, implementation notes in a closed `<details>` under their step.

### Visuals that fit

**Before and after in words** fit a `table.c-compare` (one row per property). For a small before-and-after drawing, use the same layout on both sides, with new parts outlined in the accent and removed parts dashed. Use a Mermaid flowchart in `<pre class="mermaid">` when a proposed workflow has loops or more than about eight nodes.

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

**A tree of what is touched**, when the change spreads over files: quiet git letters, not colours, and a few words per file.

```html
<c-visual>
  <Tree>
    <Item title="src" icon="folder">
      <Item title="pages.ts" meta="Add">Serve pages on a second origin.</Item>
      <Item title="display.ts" meta="Edit">Add show_page.</Item>
    </Item>
  </Tree>
</c-visual>
```

### Skeleton

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Pages beside the chat</title>
<style>
  main { max-width: 760px; margin: 0 auto; display: grid; gap: 56px; }
  header, section { display: grid; gap: 16px; }
  .repo { color: var(--hue-fg); font-weight: 500; }
  .steps { margin: 0; padding-left: 24px; display: grid; gap: 12px; }
  .steps small { color: var(--text-2); }
</style>
</head>
<body>
<main>
  <header><h1>Pages beside the chat</h1>
    <dl class="c-facts"><dt>Goal</dt><dd>What is true afterwards.</dd><dt>Change</dt><dd>What you will do.</dd></dl>
    <ol class="c-assume"><li>Something you believe and didn't check, in one line.</li></ol></header>
  <section><h2>Pages get their own origin; the API stays put</h2><!-- before/after or a tree --></section>
  <section><h2>Five steps; 2 and 3 can run at the same time</h2><ol class="steps">
    <li><b>Tool and checks</b> in <code>src/display.ts</code> of <span class="repo" data-repo="centurion">centurion</span><br><small>Done when the checks catch a boxed paragraph</small></li>
  </ol></section>
  <section><h2>Risks</h2><dl class="c-risks"><dt>The risk</dt><dd>What we'd do</dd></dl></section>
  <c-visual>
    <Ask key="first-step" title="Which step comes first?" recommend="checks">
      <Choice key="checks" title="Add the checks">Validate the sample pages first.</Choice>
      <Choice key="panel" title="Build the panel">Test the layout in the app first.</Choice>
    </Ask>
  </c-visual>
</main>
</body>
</html>
```
