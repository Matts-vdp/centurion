Use an inline `Ask` when the question comes out of something you just explained in the reply. Use `ask_user` when the question stands on its own, or when you're collecting and sorting questions from experts.

Here are the two side by side, with the same points in the same order:

```visual id=compare
<Row>
  <Card title="Inline Ask" icon="message-square">
    A ```visual block inside the reply text.
    <Card icon="check" tone="ok" title="Sits next to the paragraph or visual it depends on" />
    <Card icon="check" tone="ok" title="Choices can hold small visuals (a Card, a Code excerpt)" />
    <Card icon="x" tone="bad" title="Only in a chat's reply; an expert's replies go to its chat" />
    <Card icon="x" tone="bad" title="No resolved or routed lists, so no triage" />
    <Card icon="arrow-right" title="Then: the answers go out with your next message (Enter)" />
  </Card>
  <Card title="ask_user" icon="list-checks">
    A tool call that opens one question set.
    <Card icon="check" tone="ok" title="Any agent can use it, experts included" />
    <Card icon="check" tone="ok" title="Shows resolved and routed questions next to open ones" />
    <Card icon="x" tone="bad" title="Separate from the explanation, so each question needs its own context" />
    <Card icon="x" tone="bad" title="The agent has to end its turn and wait" />
    <Card icon="arrow-right" title="Then: one message with all the answers, or the set's own Send" />
  </Card>
</Row>
```

Both feed the same question state. The Stop hook collects a turn's checked inline `Ask`s, and when the turn finishes the manager opens them as a single set tied to that turn's prompt. So the real difference is where the question sits and who can ask it. How you answer is the same either way.

**When a chat should use which:**

1. **Inline `Ask`** when the question depends on a comparison, a finding or a plan in the same reply. Example: "Which of these two cache options?" goes right under the two option cards. This is the default for a chat. `guide/agent.md:60` and the decision pattern both say so.
2. **`ask_user`** when there's nothing to explain first, such as a quick "which branch should I work on?". It's also the right tool when an orchestrator collects questions from its experts after a round. The `resolved` and `routed` lists let you see what the orchestrator already settled and what it passed on to another expert, alongside what still needs you.
3. **Not both in one turn for the same question.** A set made by either one gets folded aside if you send from the composer without answering it. It can still be answered later, but nothing asks for it again.

The rule of thumb: if the question needs the reply above it to make sense, it belongs inline. If it makes sense on its own, use `ask_user`.