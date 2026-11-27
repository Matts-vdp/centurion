# Report page

For what several tracks, experts or steps did: the end of a round, a status update, the result of a long task.

## Opens with

Three lines, each starting with its state: what is **done**, what is **not done** (and why, in a few words), and what **needs the user**. If nothing needs the user, say that. A reader who stops here knows whether to act.

## Body

- **One row per track or item:** its name, its repo in the repo's identity hue, its state as a dot with a word, the result in one line, and a link to its findings or branch. Numbers that matter (duration, cost, tests passed) in a mono column on the right.
- Rows in the order the reader acts on them: needs you, failed, running, done.
- Detail per track only where it changes what the user does next; the rest is behind the link or in a closed `<details>`.
- When timing matters (what ran in parallel, what waited for what), draw it.

## Ends with

The next steps, each one line saying who does it. A choice among next steps is a `<c-decision>`.

## Pitfalls

- Stat tiles ("4 tracks · 3 done · 1 failed") instead of the three opening lines.
- A card per track with a paragraph inside.
- Copying each expert's findings into the page. Summarise in a line and link.
- State only as colour, or colour used for repos and states at once on the same element.
- Leaving out what failed, or burying it under what went well.

## Visuals that fit

**Tracks on a time axis, to scale**, when the round's story is its timing. Each bar runs from the track's start to its end, in the repo's hue; the state is a dot with a word on the right, so hue and state never compete. A gap before a bar shows what it waited for.

```html
<figure class="lanes">
  <div class="lane h3"><span class="who">auth</span><div class="track"><i style="left:0; width:30%"></i></div><span class="st done">Done</span></div>
  <div class="lane h2"><span class="who">web</span><div class="track"><i style="left:0; width:55%"></i></div><span class="st done">Done</span></div>
  <div class="lane h5"><span class="who">api</span><div class="track"><i style="left:30%; width:45%"></i></div><span class="st run">Running</span></div>
  <div class="ticks"><span style="left:0">0</span><span style="left:50%">20</span><span style="left:100%">40 min</span></div>
  <figcaption>api waited for auth's new token format, then started at 12 min.</figcaption>
</figure>
<style>
  .lane { display: grid; grid-template-columns: 56px minmax(0, 1fr) 88px; gap: 12px; align-items: center; padding: 4px 0; }
  .h2 { --bg: var(--id-2-bg); --fg: var(--id-2-fg); } .h3 { --bg: var(--id-3-bg); --fg: var(--id-3-fg); }
  .h5 { --bg: var(--id-5-bg); --fg: var(--id-5-fg); }
  .who { color: var(--fg); font-weight: 500; font-size: 13.5px; }
  .track { position: relative; height: 14px; }
  .track i { position: absolute; top: 0; bottom: 0; border-radius: 3px; background: var(--bg); box-shadow: inset 0 0 0 1px var(--fg); }
  .st { font-size: 13px; } .st::before { content: ''; display: inline-block; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; background: currentColor; }
  .st.done { color: var(--done); } .st.run { color: var(--running); }
  .ticks { position: relative; height: 18px; margin: 4px 100px 0 68px; font: 12px var(--mono); color: var(--text-3); }
  .ticks span { position: absolute; translate: -50% 0; white-space: nowrap; }
  .lanes figcaption { font-size: 13.5px; color: var(--text-3); margin-top: 8px; }
</style>
```

## Skeleton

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
  .rows { display: grid; grid-template-columns: max-content max-content minmax(0, 1fr) max-content; gap: 0 16px; }
  .rows > div { display: contents; } .rows > div > * { padding: 10px 0; border-top: 1px solid var(--line); }
  .num { font: 13px var(--mono); color: var(--text-2); text-align: right; }
</style>
</head>
<body>
<main>
  <header><h1>Round 2: token refresh</h1>
    <ul class="status"><li><b>Done</b>…</li><li><b>Not done</b>…</li><li><b>Needs you</b>…</li></ul></header>
  <section><h2>Tracks</h2><div class="rows">
    <div><span>Name</span><span>repo</span><span>State, and the result in one line · <a href="…">findings</a></span><span class="num">12 min</span></div>
  </div></section>
  <section><h2>Next</h2><ol><li>Who does what</li></ol></section>
</main>
</body>
</html>
```
