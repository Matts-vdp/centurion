I've written the page at `.centurion/pages/state-machine.html` and opened it beside the chat. It has a Mermaid diagram of every state and the move between them. Under the diagram are sections on what creates a run, Run now and Skip, how runs are picked to start (the `drain` step, which caps how many run at once), and how the agent's queue gives each run its final state. Each section has the lines from `src/schedule.ts` and `src/manager.ts` that prove it.

Two things to know:
- **Not run:** the page comes from reading the code only; I didn't start a run to watch the states change.
- **Layout not checked yet:** the text checks pass, but no panel drew the page while I was working, so the layout and the Mermaid diagram haven't been looked at. Opening it in the Page panel will run that check.

You don't need to decide anything. Tell me if a transition reads wrong or you want a section added.