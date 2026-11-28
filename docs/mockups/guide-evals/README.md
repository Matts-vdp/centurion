# Guide evals

A fixed set of tasks for measuring changes to the guide (`guide/`, served by `visual_guide`). The plan is `docs/page-guide-plan.md`, section 5.

## The tasks

`tasks.json`: six page tasks, one per pattern plus a state machine, and two reply tasks. Each says what a good answer would roughly look like (`expect`), as a reminder for scoring, not a target the agents see. They run on this repo at the commit in `subject`, so the content stays the same and only the guide changes between rounds.

## Running a round

1. Make a worktree of this repo at the subject commit, outside the repo: `git worktree add <scratch>/eval-subject 332408a`.
2. Start a test manager from this checkout (the guide under test) with its own config, port and state file, and `orchestratorFolder` set to the worktree. Remove the host session's `CLAUDE*` variables first.
3. `node scripts/guide-eval.mjs --url http://127.0.0.1:<port> --token <token> --out docs/mockups/guide-evals/<round> [--model opus --effort medium] [--only id,id] [--parallel 4]`

The script starts one chat per task, waits for each to finish, and writes to the round's folder:
- `<id>.html`: the page as the agent wrote it, and `<id>.export.html`, the standalone copy (opens in any browser);
- `<id>.reply.md`: the final reply;
- `results.json`: per task the chat id, model, cost, duration, turn count, the visuals and page parts used, and errors.

Open the pages in the test manager's UI for scoring (Mermaid draws there), in light and dark, at panel width and full screen.

## Scoring

Per page or reply, 1 to 3 on each:

| | 1 | 2 | 3 |
|---|---|---|---|
| **Clear** | After ten seconds, it is unclear what this is about or what is asked | The point is there but takes reading | The first screen says what it is about and what is asked |
| **Form** | Wrong level for most content: prose in grids, or a costly figure for a simple point | Mostly right, one or two misses | Each piece of content has the cheapest form that carries its shape |
| **Readable** | Hard to scan; walls of label/value or text; questions far from their context | Scannable with effort | Claims lead, evidence follows, the eye knows where to go; each question sits with its context |
| **Looks** | Inconsistent with `docs/ui-design.md`, broken in a theme or width | Fine | Polished in light and dark, at both widths |

Plus, from `results.json`: **cost** (USD) and **turns**. Note one line on what stood out per item. Scores go in `<round>/scores.md`.
