# Decision

For one or more choices the user has to make: options to compare, open questions before work can go on.

## Opens with

What is being decided, and one line on why it needs deciding now and what it blocks. The first question follows right away.

## Body

Per question:
- Above the options, only what they don't already say: the constraint, the one fact that decides it.
- The options with the same points in the same order under each, costs as visible as benefits, ending with what happens after that choice.
- Recommend where you can, with the reasons and the case against right after, and the assumptions under it.
- When the options differ in how something works, show it: the same picture per option, only the difference changed.
- With more than about four options, group them or split the question.
- The question comes right after its options and reasons, once. Several questions each sit in their own section.

## Ends with

Nothing after the last question but, at most, what happens once it is answered. When the user has answered, don't ask again: say in one line what was chosen and go on.

## Pitfalls

- A paragraph of background before the question.
- The recommendation hidden at the end, or resting on an assumption you don't state.

## In a reply

Show the options side by side when their trade-offs compare at a glance. Use the same points in the same order. Put the reasons, the case against and the assumptions where the reader needs them, then place the question beside the comparison.

```visual id=options
<Row>
  <Card title="A: In memory" badge="Recommended" tone="accent">
    <Card icon="check" tone="ok" title="Nothing new to run" />
    <Card icon="x" tone="bad" title="A restart drops every token" />
    <Card icon="arrow-right" title="Then: a map in auth/cache.ts" />
  </Card>
  <Card title="B: In Redis">
    <Card icon="check" tone="ok" title="Survives restarts, shared by every process" />
    <Card icon="x" tone="bad" title="One more service to run and watch" />
    <Card icon="arrow-right" title="Then: a Redis client in auth" />
  </Card>
</Row>
```

When the options differ in where something travels, one small flow per option, with the same nodes in the same order:

```visual id=path-b
<Row arrows>
  <Card title="App" />
  <Card title="Redis" tone="accent" arrow="every read" />
  <Card title="Auth" arrow="on a miss" />
</Row>
```

{{replyQuestions}}

## On a page

One section per question, headed by the question as a claim ("Alerts belong in the bell and each agent's menu"): what decides it, the options, your recommendation with the case against, its assumptions, then its `Ask` right there. With several questions, a `<c-contents>` on the first screen. When the user has answered, mark the question `settled` in the next version (it becomes one line where it is), unless the answer needs a follow-up first.

### Forms that fit

**Reasons as rows next to the question**, when the options differ in what they cost and give:

```html
<c-visual>
  <Card title="B: the same switches in the bell and each agent's menu" badge="Recommended" tone="accent">
    <Card icon="check" tone="ok" title="Defaults and per-agent overrides in places you already look" />
    <Card icon="x" tone="bad" title="Overrides spread across agents">Only the bell's "2 agents differ" line shows them together.</Card>
    <Card icon="lightbulb" title="A settings dialog planned anyway would favour C" />
  </Card>
  <Ask key="alerts" title="Where should the per-event switches live?" recommend="b">
    <Choice key="a" title="A, more rows in the bell">One switch per agent, as today.</Choice>
    <Choice key="b" title="B, the bell and each agent's menu">Default, On or Off per agent.</Choice>
  </Ask>
</c-visual>
```

**One mockup with a switch**, when the options look different (a UI, a layout): the same frame for every option, cropped to what differs, showing the recommended one first, and the `Ask` right after it. The `option-switch` recipe has it.

Two or three small mockups can sit side by side instead. Options that differ in where something travels get a small Row per option inside each Choice; a larger flow is Mermaid; cost or speed is Bars on one scale above the Ask.
