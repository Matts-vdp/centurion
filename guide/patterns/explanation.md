# Explanation

For how something works, why something happened, or what an investigation found. Also for research findings.

## Opens with

The answer in one sentence (the cause, the mechanism, the finding), the one fact or number that proves it, and the assumptions it rests on. A reader who stops here knows the answer and what it hangs on.

## Body

- **Only the slice that matters:** the path through the system that explains this answer, not the whole system.
- **The mechanism drawn** where it has a shape: a flow, a sequence, numbers over time.
- **The code that proves it,** a few lines with the ones that matter marked, each excerpt with one sentence on what it shows.
- Several findings get IDs (`F1`, `F2`), each a row that leads with its claim and says how it was checked; findings that connect go in a diagram.
- **Something with many states** (a state machine, a lifecycle) is drawn as one, not listed as transitions in prose.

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

A lede with the answer and its proof, `Assumes` under it, then one section per step of the reasoning, each headed by its claim: the mechanism drawn, the code that proves it, findings as rows. Questions, if any, follow the finding they are about.

### Forms that fit

**The mechanism tied to its code**, when a few lines explain it:

```html
<c-visual>
  <Linked>
    <Card title="Subtract the base" link="base">A resumed process starts from the restored total.</Card>
    <Code lang="ts" links="1=base">
const turnCost = total - this.lastTotalCost;
    </Code>
  </Linked>
</c-visual>
```

**Findings as rows**, the claim as title, how it was checked as meta:

```html
<c-visual>
  <Card title="Why resumed chats cost twice">
    <Card icon="circle-check" tone="ok" title="F1 The base is zero after a resume" meta="seen in two runs" />
    <Card icon="circle-help" title="F2 Keep-warm pings add to it" meta="a guess" />
  </Card>
</c-visual>
```

**States and transitions** as Mermaid, with one line under it on the transition that matters:

```html
<pre class="mermaid">stateDiagram-v2
  [*] --&gt; waiting
  waiting --&gt; queued: message sent
  queued --&gt; running: delivered
  running --&gt; done
  running --&gt; failed</pre>
```

When the reader should follow a request or a state change one move at a time, use Steps over a Row of Cards. For a state space too large to show still, a stepper with the events as buttons that highlights the current state (html guide, Interaction). Numbers over time go in Bars or a small chart to scale.
