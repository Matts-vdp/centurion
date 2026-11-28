Use an inline Ask when the question is about something you just showed me. Use `ask_user` when the question stands alone, or when it bundles several questions, for example during expert triage. Both end up in the same question-set state (`src/decisions.ts`), and your answers come back as a message either way. The difference is where the question sits and what it can carry.

```visual id=compare
<Row>
  <Card icon="message-square" title="Inline Ask" badge="Default in a chat" tone="accent">
    An `Ask` with `Choice` options inside a ```visual block, placed next to the paragraph or visual it is about.
    <Card icon="check" tone="ok" title="The question sits next to its context" />
    <Card icon="check" tone="ok" title="Choices can hold a small Card or Code excerpt" />
    <Card icon="check" tone="ok" title="Answers go out with your next message (Enter)" />
    <Card icon="x" tone="bad" title="Only in replies and pages, not for experts" />
    <More>The Stop hook checks the block and collects its questions. The Manager opens one set when the turn completes, keyed to the turn's prompt. If a block is broken, its question appears only after the correction.</More>
  </Card>
  <Card icon="list-checks" title="ask_user">
    A tool call that opens a question set as its own block in the transcript. The turn then ends.
    <Card icon="check" tone="ok" title="Works for every agent; experts can only use this" />
    <Card icon="check" tone="ok" title="Lists resolved and routed questions with the open ones" />
    <Card icon="check" tone="ok" title="Text answers and per-question context" />
    <Card icon="x" tone="bad" title="Separated from the explanation it relates to" />
  </Card>
</Row>
```

For a chat, the choice comes down to three cases:

```visual id=when
<Column>
  <Card icon="target" title="The question is about an option, finding or plan in this reply" meta="inline Ask">
    "Which of these two fixes?" goes right under the options it compares.
  </Card>
  <Card icon="users" title="Triage after a round: the experts' questions" meta="ask_user">
    Group the questions you answered yourself (`resolved`) and the ones you sent to another expert (`routed`) with the ones only you can answer, so you see all of them together.
  </Card>
  <Card icon="circle-help" title="A question with nothing to show, or that blocks the work" meta="ask_user">
    "Which repo holds the billing code?" doesn't need a reply built around it.
  </Card>
</Column>
```

Don't ask the same question both ways in one turn. You'd get two sets, and sending from the composer sets the other one aside.

This rests on the current guide text ("Prefer inline `Ask` … Use `ask_user` for standalone questions or triage") and on `CLAUDE.md`. I didn't run either one in the UI for this answer.