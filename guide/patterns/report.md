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

The three state lines as the lede, then the tracks, one row each, in the order the reader acts on them. A question about one track (an expert's open question, a failure with options) sits right under its row; the choice of what comes next ends the page.

### Forms that fit

**Tracks as a table**, when each has several numbers: the state as a `State` in its cell, the repo with its hue.

```html
<table>
  <thead><tr><th>Track</th><th>State</th><th>Result</th><th>Took</th></tr></thead>
  <tbody>
    <tr><td>T3 <span class="repo" data-repo="api">api-limits</span></td><td><c-visual><State state="failed" /></c-visual></td><td>The rate limiter needs Redis 7; production runs 6.2. <a href="…">findings</a></td><td>31 min</td></tr>
  </tbody>
</table>
<style>.repo { color: var(--hue-fg); font-weight: 500; }</style>
```

**Tracks on a time axis, to scale**, when the round's story is its timing: each bar from the track's start to its end in the repo's hue, a gap before a bar for what it waited for.

```html
<figure class="lanes">
  <div class="lane" data-repo="auth"><span class="who">auth</span><div class="track"><i style="left:0; width:30%"></i></div></div>
  <div class="lane" data-repo="api"><span class="who">api</span><div class="track"><i style="left:30%; width:45%"></i></div></div>
  <figcaption>api waited for auth's new token format, then started at 12 min.</figcaption>
</figure>
<style>
  .lane { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 12px; align-items: center; }
  .who { color: var(--hue-fg); font-weight: 500; font-size: 13.5px; }
  .track { position: relative; height: 14px; }
  .track i { position: absolute; inset-block: 0; border-radius: 3px; background: var(--hue-bg); box-shadow: inset 0 0 0 1px var(--hue-fg); }
  .lanes figcaption { font-size: 13.5px; color: var(--text-3); }
</style>
```

A few tracks with one line each read best as the Card rows from the reply. A branching dependency between tracks is Mermaid.
