# Review

For a review of a change, a pull request, a design or a document.

## Opens with

The verdict in one line (ready, ready after fixes, not ready), the one to three findings that decide it, and the assumptions the verdict rests on.

## Body

Findings by severity, blocking ones first. Each finding:
- has an ID (`R1`, `R2`);
- starts with what is wrong, in a few words, then what breaks, for whom, when;
- says whether it was seen in a test or run, or read from the code only;
- sits next to its code, with the line marked;
- ends with the fix, or a question when there is a real choice.

Severity is a word (`Blocks`, `Should fix`, `Minor`), not only a colour. Minor points (naming, style) go in one compact list at the end. Praise only what is worth keeping or copying.

## Ends with

What to check by hand (what you couldn't run or see), and what was not reviewed. When the user replies about findings, the next answer covers every ID: fixed, deferred or rejected, with a reason.

## Pitfalls

- Every finding the same size, so the blocking one drowns.
- A finding that reads as certain when you only read the code.

## In a reply

The verdict in a sentence, then one Card per finding that matters, with its severity as the badge, how it was seen as meta, and the code in its More:

```visual id=r1
<Card title="R1 The retry skips the token refresh" badge="Blocks" tone="bad" meta="seen in a test" link="file:src/api/retry.ts:43">
  A retried checkout sends the expired token again, so the second try fails too.
  <More>The fix: call refresh() before the retry.
    <Code file="src/api/retry.ts" line="42" mark="43">
if (res.status === 401) {
  return send(req);
}
    </Code>
  </More>
</Card>
```

Minor points as one compact list of rows:

```visual id=minor
<Card title="Minor">
  <Card icon="pencil" title="R4 retryCount is a limit; call it maxRetries" />
  <Card icon="pencil" title="R5 The 401 branch has no test" />
</Card>
```

{{replyQuestions}}

## On a page

One `<article>` per finding with an `h3` that carries its ID, a Code excerpt with the line marked and an Ask where there is a real choice, both inside `<c-visual>`.

### Visuals that fit

For a finding about a short request path, mark the affected edge with the finding ID. Use Mermaid in `<pre class="mermaid">` when the finding depends on a loop, a more complex flow, or the order of messages in a sequence.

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

**Before and after, to scale**, for a finding about size or speed: two bars on one axis (a `table.c-compare` when the numbers alone say it).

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

### Skeleton

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Review: token refresh</title>
<style>
  main { max-width: 760px; margin: 0 auto; display: grid; gap: 56px; }
  header, section, .finding { display: grid; gap: 12px; }
  .top { margin: 0; padding-left: 20px; }
  .sure { font-size: 13.5px; color: var(--text-3); }
  .sev { font-size: 13.5px; font-weight: 500; color: var(--failed); }
  .sev.minor { color: var(--text-2); }
</style>
</head>
<body>
<main>
  <header><h1>Review: token refresh</h1>
    <p class="c-lede">Ready after one fix: the retry skips the refresh.</p>
    <ol class="top"><li><a href="#r1">R1 Retry skips the refresh</a></li></ol>
    <ol class="c-assume"><li>Retries only run on the checkout path.</li></ol></header>
  <section><h2>Blocks</h2>
    <article class="finding" id="r1"><h3>R1 · The retry skips the token refresh</h3>
      <p>Why it matters, in one or two sentences. <span class="sev">Blocks</span></p>
      <p class="sure">Seen in a failing run of the retry test.</p>
      <c-visual>
        <Code file="src/api/retry.ts" line="43" mark="43">
return checkout(request);
        </Code>
      </c-visual>
      <p>The fix, or a decision below.</p></article></section>
  <section><h2>Check by hand</h2><ul><li>…</li></ul></section>
</main>
</body>
</html>
```
