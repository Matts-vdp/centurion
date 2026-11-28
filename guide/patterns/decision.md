# Decision

For one or more choices the user has to make: options to compare, open questions before work can go on.

## Opens with

What is being decided, and one line on why it needs deciding now and what it blocks. The first question follows right away.

## Body

Per question:
- Above the options, only what they don't already say: the constraint, the one fact that decides it.
- The options with the same points in the same order under each, costs as visible as benefits, ending with what happens after that choice. When you ask, the options are the question's Choices, each holding its own points: show each option once.
- Recommend where you can, with the reasons and the case against right after, and the assumptions under it.
- When the options differ in how something works, show it: the same picture per option, only the difference changed.
- With more than about four options, group them or split the question.
- The question comes right after what decides it, once. Several questions each sit in their own section.

## Ends with

Nothing after the last question but, at most, what happens once it is answered. When the user has answered, don't ask again: say in one line what was chosen and go on.

## Pitfalls

- A paragraph of background before the question.
- The recommendation hidden at the end, or resting on an assumption you don't state.

## In a reply

Show the options side by side when their trade-offs compare at a glance and you are not asking yet. Use the same points in the same order. When you ask, the same rows go inside each `Choice` instead (the components' Ask example), so each option appears once; the reasons for your pick, the case against and the assumptions go just before the question.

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

**Reasons as rows inside the Choices**, when the options differ in what they cost and give. The question is the comparison; nothing repeats the options above it:

```html
<p>I recommend B: each switch sits where you already look. The case against: overrides spread across agents. A settings dialog planned anyway would favour C.</p>
<c-visual>
  <Ask key="alerts" title="Where should the per-event switches live?" recommend="b">
    <Choice key="a" title="A, more rows in the bell">
      <Card icon="check" tone="ok" title="Everything in one place" />
      <Card icon="x" tone="bad" title="The popover grows with every agent" />
    </Choice>
    <Choice key="b" title="B, the bell and each agent's menu">
      <Card icon="check" tone="ok" title="Defaults and overrides where you already look" />
      <Card icon="x" tone="bad" title="Overrides spread across agents">The bell's "2 agents differ" line names them.</Card>
    </Choice>
  </Ask>
</c-visual>
```

**One mockup with a switch**, when the options look different (a UI, a layout): the same frame for every option, cropped to what differs, showing the recommended one first, and the `Ask` right after it. The `option-switch` recipe has it.

Two or three small mockups can sit side by side instead, each marked `data-choice="alerts:a"`: then the mockups are the options, and the Ask under them keeps only the question and Other. Options that differ in where something travels get a small Row per option inside each Choice, or a Row per option with `choice="key"` beside each other; a larger flow is Mermaid; cost or speed is Bars on one scale above the Ask.
