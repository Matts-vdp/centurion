# Plan

For work the user should approve before it starts: a feature, a refactor, a change across repos.

## Opens with

The goal and the change, one sentence each: what will be true afterwards, and what you will do to get there. Then the assumptions, before the steps, so the user can correct one before reading on. Then, if anything needs the user before work can start, one line.

## Body

- **What changes, drawn:** the structure before and after, or a tree of what is touched, so the reader sees the size of the change before any step.
- **Numbered steps,** one line each: what it does, where (files, or the repo), and how you'll know it's done. Mark which can run at the same time and which wait. Over about 7 steps, group them into phases.
- Only the detail a reviewer needs to approve; implementation notes stay folded under their step.
- **Risks,** each with what you would do about it. A risk without a response is a question: ask it.
- **Questions where they arise:** each right after the step or risk it changes, each option saying what it changes in the plan.

## Ends with

What is deliberately left out, in one line.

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

The lede states the goal and the change, one sentence each, then `Assumes`. Then what changes, drawn; the steps as an `ol`, implementation notes in a closed `<details>` under their step; risks as rows. Each question sits under the step or risk it changes.

### Forms that fit

**What the user will see, before and after**, when the plan changes a UI: the same mockup frame on both sides, new parts outlined in the accent, removed parts dashed. A plain table carries a before and after in words, one row per property, the after column last.

```html
<figure class="ba">
  <div class="mock"><!-- before: the sidebar row with the full path --></div>
  <div class="mock"><!-- after: the same row, the repo name, the path as a hint --><span class="new">backend</span></div>
  <figcaption>Every place that shows a folder shows the repo name; the path stays one hover away.</figcaption>
</figure>
<style>
  .ba { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px 24px; }
  .ba figcaption { grid-column: 1 / -1; font-size: 13.5px; color: var(--text-3); }
  .ba .mock { padding: 16px; border-radius: 12px; background: var(--fill); }
  .ba .new { outline: 1.5px solid var(--accent-line); outline-offset: 2px; border-radius: 4px; }
</style>
```

**A tree of what is touched**, when the change spreads over files: quiet git letters, not colours, and a few words per file.

```html
<c-visual>
  <Tree>
    <Item title="src" icon="folder">
      <Item title="repos.ts" meta="Add">The label for a folder.</Item>
      <Item title="tools.ts" meta="Edit">Accept a repo name as a folder.</Item>
    </Item>
  </Tree>
</c-visual>
```

**Risks as rows, a question under the one that needs it:**

```html
<c-visual>
  <Card title="Risks">
    <Card icon="triangle-alert" tone="warn" title="Hues change for existing experts">Take the hue from the name without the prefix.</Card>
    <Card icon="triangle-alert" tone="warn" title="Two repos with one name">Show the parent folder too.</Card>
  </Card>
  <Ask key="same-name" title="How should two repos with one name show?" recommend="parent">
    <Choice key="parent" title="With their parent folder">work/api and oss/api.</Choice>
    <Choice key="number" title="Numbered">api and api 2.</Choice>
  </Ask>
</c-visual>
```

A proposed workflow with loops or more than about eight nodes is a Mermaid flowchart. Phases over time are a Timeline, or the `lanes` recipe when durations matter.
