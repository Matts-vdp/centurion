# Review page

For a review of a change, a pull request, a design or a document.

## Opens with

The verdict in one line (ready, ready after fixes, not ready) and the one to three findings that decide it, each as a single line that links to its place on the page. Then what the verdict assumes and you couldn't check (how it's deployed, who calls it, what the change is for), numbered, one line each.

## Body

Findings by severity, the ones that block first. Each finding:
- has a short ID (`R1`, `R2`) the user and you can refer to; keep IDs stable across versions;
- starts with what is wrong, in a few words, then why it matters (what breaks, for whom, when);
- says how sure you are: seen in a test or a run, or read from the code only;
- sits next to the code it is about, with `<c-code>` and the line marked;
- ends with the fix, or the options for it when there is a real choice (a `<c-decision>`).

Minor points (naming, style) go in one compact list at the end, not as full findings. Say what is good only where it is worth keeping or copying.

## Ends with

What to check by hand (what you couldn't run or see), and what was not reviewed. When the user replies about findings, answer for every ID in the next version: fixed, deferred with a reason, or rejected with a reason.

## Pitfalls

- The verdict at the bottom.
- Every finding the same size, so the blocking one drowns.
- Findings without the code, or with a whole file pasted.
- Severity shown only by colour: write the word (`Blocks`, `Should fix`, `Minor`).
- Praise and nits padding out the page.
- A finding that reads as certain when you only read the code.

## Visuals that fit

**Where on the path it goes wrong**, when a finding is about flow: the request path as a short row of nodes, with the finding marked on the step where it happens and its ID beside it. The reader sees which callers are affected without reading.

```html
<svg class="path" viewBox="0 0 600 72" role="img" aria-label="R1: the retry skips the token refresh between API and Auth">
  <rect x="0" y="20" width="110" height="32" rx="6"/><text x="55" y="40">Checkout</text>
  <rect x="244" y="20" width="110" height="32" rx="6"/><text x="299" y="40">API</text>
  <rect x="488" y="20" width="110" height="32" rx="6"/><text x="543" y="40">Auth</text>
  <path class="edge" d="M110 36H240"/><path class="edge bad" d="M354 36H484"/>
  <circle class="dot" cx="419" cy="36" r="5"/><text class="id" x="419" y="66">R1 no refresh</text>
</svg>
<style>
  .path { display: block; width: 100%; height: auto; }
  .path rect { fill: var(--fill); } .path text { fill: var(--text-2); font: 500 12px var(--font); text-anchor: middle; }
  .path .edge { stroke: var(--text-3); stroke-width: 1.5; } .path .bad { stroke: var(--failed); }
  .path .dot { fill: var(--failed); } .path .id { fill: var(--failed); }
</style>
```

**Before and after, measured to scale**, when a finding is about size or speed: two bars on one axis, so a regression is seen at once.

```html
<div class="measure">
  <span>Before</span><i style="width:35%"></i><b>120 ms</b>
  <span>After</span><i class="worse" style="width:100%"></i><b>340 ms</b>
</div>
<p class="axis">p95 of /checkout, 0 to 340 ms</p>
<style>
  .measure { display: grid; grid-template-columns: 56px minmax(0, 1fr) 64px; gap: 8px 12px; align-items: center; }
  .measure i { height: 14px; border-radius: 3px; background: var(--fill-2); }
  .measure i.worse { background: var(--failed-soft); box-shadow: inset 0 0 0 1px var(--failed); }
  .measure b { font: 400 13px var(--mono); } .axis { font-size: 12.5px; color: var(--text-3); }
</style>
```

## Skeleton

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Review: token refresh</title>
<style>
  main { max-width: 760px; margin: 0 auto; display: grid; gap: 56px; }
  section, .finding { display: grid; gap: 12px; }
  .verdict { font-size: 18px; margin-top: 12px; max-width: 58ch; }
  .top { margin: 12px 0 0; padding-left: 20px; }
  .assume { margin: 12px 0 0; padding-left: 20px; font-size: 13.5px; color: var(--text-2); max-width: 68ch; }
  .sure { font-size: 13.5px; color: var(--text-3); }
  .sev { font-size: 13.5px; font-weight: 500; color: var(--failed); }
  .sev.minor { color: var(--text-2); }
</style>
</head>
<body>
<main>
  <header><h1>Review: token refresh</h1>
    <p class="verdict">Ready after one fix: the retry skips the refresh.</p>
    <ol class="top"><li><a href="#r1">R1 Retry skips the refresh</a></li></ol>
    <ol class="assume"><li>Assumes retries only run on the checkout path.</li></ol></header>
  <section><h2>Blocks</h2>
    <article class="finding" id="r1"><h3>R1 · The retry skips the token refresh</h3>
      <p>Why it matters, in one or two sentences. <span class="sev">Blocks</span></p>
      <p class="sure">Seen in a failing run of the retry test.</p>
      <c-code file="src/api/retry.ts" lines="40-46" mark="43"></c-code>
      <p>The fix, or a decision below.</p></article></section>
  <section><h2>Check by hand</h2><ul><li>…</li></ul></section>
</main>
</body>
</html>
```
