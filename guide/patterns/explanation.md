# Explanation

For how something works, why something happened, or what an investigation found. Also for research findings.

## Opens with

The answer in one sentence (the cause, the mechanism, the finding), the one fact or number that proves it, and the assumptions it rests on. A reader who stops here knows the answer and what it hangs on.

## Body

- **Only the slice that matters:** the path through the system that explains this answer, not the whole system.
- **The mechanism drawn** where it has a shape: a flow, a sequence, numbers over time.
- **The code that proves it,** a few lines with the ones that matter marked, each excerpt with one sentence on what it shows.
- Several findings get IDs (`F1`, `F2`); findings that compare go in aligned rows, findings that connect in a diagram.

## Ends with

What was left out and where to look next, in a few lines. Sources in one quiet line.

## Pitfalls

- Telling the investigation as a story ("first I looked at…"). Give the result, then the evidence.
- Facts and guesses mixed in one list, or a guess that reads like a fact.
- A diagram of the whole architecture when one path matters.

## In a reply

The answer in a sentence, then the path that explains it, with the step that goes wrong marked:

```visual id=path
<Column arrows>
  <Card icon="monitor" title="Browser" />
  <Card icon="server" title="API" arrow="order + token" />
  <Card icon="key-round" title="Auth" tone="bad" arrow="still valid?">The token expired; the retry skips the refresh</Card>
</Column>
```

Then the lines that prove it, under the sentence they prove:

```visual id=proof
<Code file="src/agent.ts" line="382" mark="383">
const total = result.total_cost_usd ?? this.lastTotalCost;
const turnCost = total - this.lastTotalCost;
</Code>
```

Findings with how each was checked; the evidence folds open:

```visual id=findings
<Card icon="search" title="Why resumed chats cost twice">
  <Card icon="circle-check" tone="ok" title="F1 The base is zero after a resume" meta="seen in a run">
    <More>A resumed process starts from the restored total, and the first turn subtracts 0.</More>
  </Card>
  <Card icon="circle-help" title="F2 Keep-warm pings add to it" meta="a guess" />
</Card>
```

Numbers to scale when a number is the point: `Bars`, with the wrong one `tone="bad"`. A sequence between more than three parties, or with loops, is a ```mermaid sequence diagram.

{{replyQuestions}}

## On a page

The mechanism drawn or stepped through (`<c-steps>`), the code with `<c-code>`, findings in a `dl.c-facts`.

### Visuals that fit

**A sequence to step through**, for how a request flows or how a bug happens (define the `#arrow` marker once in `<defs>`).

```html
<c-steps>
  <svg class="seq" viewBox="0 0 560 170" role="img" aria-label="An order with an expired token">
    <text x="60" y="16">Browser</text><text x="280" y="16">API</text><text x="500" y="16">Auth</text>
    <path class="life" d="M60 28V164M280 28V164M500 28V164"/>
    <g data-step="1"><path class="msg" d="M60 60H274"/><text x="170" y="52">order + token</text></g>
    <g data-step="2"><path class="msg" d="M280 100H494"/><text x="390" y="92">still valid?</text></g>
    <g data-step="3"><path class="msg hot" d="M500 140H286"/><text x="390" y="132">expired, refreshed</text></g>
  </svg>
  <c-step>The browser sends the order with its token.</c-step>
  <c-step>The API asks Auth whether the token is still valid.</c-step>
  <c-step>It expired, so Auth refreshes it before the order goes on.</c-step>
</c-steps>
<style>
  .seq { display: block; width: 100%; height: auto; }
  .seq text { fill: var(--text-2); font: 500 12.5px var(--font); text-anchor: middle; }
  .seq .life { stroke: var(--line); }
  .seq .msg { stroke: var(--text-3); stroke-width: 1.5; marker-end: url(#arrow); }
  .seq .hot { stroke: var(--failed); }
</style>
```

**Numbers to scale, linked to the code:** a wrong number is clearer as a bar that is visibly too long. Lines still in the repo join the link through `<c-code links="383=cost">`; the pasted line here is an old one.

```html
<c-linked>
  <div class="bars">
    <span>Turn 3</span><i style="width:30%"></i><b>+0.15</b>
    <span>Turn 4</span><i class="wrong" style="width:90%" data-link="cost"></i>
    <b data-link="cost">+0.45 <small>should be +0.03</small></b>
  </div>
  <pre><span data-link="cost">const turnCost = total - this.lastTotalCost;</span></pre>
</c-linked>
<style>
  .bars { display: grid; grid-template-columns: 56px minmax(0, 1fr) 128px; gap: 8px 12px; align-items: center; }
  .bars i { height: 14px; border-radius: 3px; background: var(--fill-2); }
  .bars i.wrong { background: var(--failed-soft); box-shadow: inset 0 0 0 1px var(--failed); }
  .bars b { font: 400 13px var(--mono); } .bars small { display: block; color: var(--text-3); }
</style>
```

### Skeleton

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Resumed chats counted twice</title>
<style>
  main { max-width: 760px; margin: 0 auto; display: grid; gap: 56px; }
  header, section { display: grid; gap: 16px; }
  .later { font-size: 13.5px; color: var(--text-3); }
</style>
</head>
<body>
<main>
  <header><h1>Why resumed chats counted their cost twice</h1>
    <p class="c-lede">The answer in one sentence, then the fact that proves it.</p>
    <ol class="c-assume"><li>Something you didn't check.</li></ol></header>
  <section><h2>A resumed process starts from the restored total</h2><!-- the mechanism, drawn or stepped through --></section>
  <section><h2>Line 383 subtracts a base of zero</h2>
    <c-code file="src/agent.ts" lines="382-386" mark="383"></c-code>
    <p>One sentence on what these lines show.</p></section>
  <section><h2>Two runs confirm it; one cause is still a guess</h2>
    <dl class="c-facts"><dt>F1 The fact</dt><dd>How it was checked</dd><dt>F2 The guess</dt><dd>A guess: why you think so</dd></dl></section>
  <p class="later">Left out: … · Next to look at: … · Sources: …</p>
</main>
</body>
</html>
```
