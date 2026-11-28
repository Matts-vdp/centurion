# Report

For what several tracks, experts or steps did: the end of a round, a status update, the result of a long task.

## Opens with

Three lines, each starting with its state: what is **done**, what is **not done** (and why, in a few words), and what **needs the user** (or that nothing does). A reader who stops here knows whether to act.

## Body

- **One row per track or item:** an ID (`T1`, `T2`), its name, its repo, its state, the result in one line, and a link to its findings, branch or expert. Numbers that matter (duration, cost, tests passed) on the right.
- Rows in the order the reader acts on them: needs you, failed, running, done.
- Detail only where it changes what the user does next; the rest behind the link.
- When timing matters (what ran in parallel, what waited), draw it.
- A result resting on something an expert assumed and didn't check says so in its row ("assumes the old token format is gone").

## Ends with

The next steps, each one line saying who does it. A choice among them is a question.

## Pitfalls

- Copying each expert's findings into the reply or page. Summarise in a line and link.
- A repo's hue and a state's colour on the same element.
- Leaving out what failed, or burying it under what went well.

## In a reply

The three state lines as text, then one row per track:

```visual id=round
<Card title="Round 2: token refresh" meta="3 tracks">
  <Card icon="circle-alert" title="T3 Checkout retry" repo="web" badge="Needs you" meta="8 min" link="expert:web-retry">Asks whether retries may refresh twice</Card>
  <Card tone="running" title="T2 API reads the new token" repo="api" meta="12 min" link="expert:api-token" />
  <Card tone="ok" title="T1 New token format" repo="auth" meta="12 min" link="expert:auth-token">Done; assumes no client reads the old format</Card>
</Card>
```

When the story is the timing, a Timeline of what started and ended when.

{{replyQuestions}}

## On a page

Rows as a grid with `span.c-state` for the state and `data-repo` on repo names; the next steps as an `ol`, a choice among them an Ask inside `<c-visual>`.

### Visuals that fit

Use Mermaid in `<pre class="mermaid">` if the report needs to explain a branching dependency flow or state transitions. Use a component or small SVG to compare a few tracks in the same layout.

**Tracks on a time axis, to scale**, when the round's story is its timing: each bar from the track's start to its end in the repo's hue, the state as a dot with a word on the right, and a gap before a bar for what it waited for.

```html
<figure class="lanes">
  <div class="lane" data-repo="auth"><span class="who">auth</span><div class="track"><i style="left:0; width:30%"></i></div><span class="c-state" data-state="done">Done</span></div>
  <div class="lane" data-repo="web"><span class="who">web</span><div class="track"><i style="left:0; width:55%"></i></div><span class="c-state" data-state="done">Done</span></div>
  <div class="lane" data-repo="api"><span class="who">api</span><div class="track"><i style="left:30%; width:45%"></i></div><span class="c-state" data-state="running">Running</span></div>
  <div class="ticks"><span style="left:0">0</span><span style="left:50%">20</span><span style="left:100%">40 min</span></div>
  <figcaption>api waited for auth's new token format, then started at 12 min.</figcaption>
</figure>
<style>
  .lane { display: grid; grid-template-columns: 56px minmax(0, 1fr) 88px; gap: 12px; align-items: center; padding: 4px 0; }
  .who { color: var(--hue-fg); font-weight: 500; font-size: 13.5px; }
  .track { position: relative; height: 14px; }
  .track i { position: absolute; top: 0; bottom: 0; border-radius: 3px; background: var(--hue-bg); box-shadow: inset 0 0 0 1px var(--hue-fg); }
  .ticks { position: relative; height: 18px; margin: 4px 100px 0 68px; font: 12px var(--mono); color: var(--text-3); }
  .ticks span { position: absolute; translate: -50% 0; white-space: nowrap; }
  .lanes figcaption { font-size: 13.5px; color: var(--text-3); margin-top: 8px; }
</style>
```

### Skeleton

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Round 2: token refresh</title>
<style>
  main { max-width: 760px; margin: 0 auto; display: grid; gap: 56px; }
  section { display: grid; gap: 12px; }
  .status { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 6px; }
  .status b { font-weight: 500; margin-right: 8px; }
  .rows { display: grid; grid-template-columns: max-content max-content max-content minmax(0, 1fr) max-content; gap: 0 16px; }
  .id { font: 13px var(--mono); color: var(--text-3); }
  .repo { color: var(--hue-fg); font-weight: 500; }
  .rows > div { display: contents; } .rows > div > * { padding: 10px 0; border-top: 1px solid var(--line); }
  .num { font: 13px var(--mono); color: var(--text-2); text-align: right; }
</style>
</head>
<body>
<main>
  <header><h1>Round 2: token refresh</h1>
    <ul class="status"><li><b>Done</b>…</li><li><b>Not done</b>…</li><li><b>Needs you</b>…</li></ul></header>
  <section><h2>Two tracks done; api waits on the new token format</h2><div class="rows">
    <div><span class="id">T1</span><span>Name</span><span class="repo" data-repo="auth">auth</span><span><span class="c-state" data-state="done">Done</span> The result in one line · <a href="…">findings</a></span><span class="num">12 min</span></div>
  </div></section>
  <section><h2>Next</h2><ol><li>Who does what</li></ol></section>
  <c-visual>
    <Ask key="next-track" title="Which track should go next?">
      <Choice key="api" title="API">Use the new token format.</Choice>
      <Choice key="web" title="Web">Exercise the checkout retry.</Choice>
    </Ask>
  </c-visual>
</main>
</body>
</html>
```
