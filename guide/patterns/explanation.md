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

Use Steps inside `<c-visual>` for the mechanism, Code for the evidence and a `dl.c-facts` for findings.

### Visuals that fit

Step through a short request in one figure. Use Linked when a card and a line of code explain each other. Put a sequence diagram, state machine or data model in `<pre class="mermaid">` when the relationships need their own layout.

```html
<c-visual>
  <Steps>
    <Step>The browser sends the order with its token.</Step>
    <Step>The API checks expiry before sending the order.</Step>
    <Row arrows>
      <Card step="1" title="Browser" />
      <Card step="2" title="API" arrow="order + token" />
    </Row>
  </Steps>
</c-visual>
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
    <c-visual>
      <Linked>
        <Card title="Subtract the base" link="base" />
        <Code lang="ts" links="1=base">
const turnCost = total - this.lastTotalCost;
        </Code>
      </Linked>
    </c-visual>
    <p>One sentence on what these lines show.</p></section>
  <section><h2>Two runs confirm it; one cause is still a guess</h2>
    <dl class="c-facts"><dt>F1 The fact</dt><dd>How it was checked</dd><dt>F2 The guess</dt><dd>A guess: why you think so</dd></dl></section>
  <p class="later">Left out: … · Next to look at: … · Sources: …</p>
</main>
</body>
</html>
```
