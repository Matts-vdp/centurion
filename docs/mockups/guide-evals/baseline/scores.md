# Baseline scores

The current guide, Opus at medium effort, subject `332408a`, run 2026-11-28. Draft scores by Claude from dark mode at full width; light mode and panel width are not checked yet. The user's scores replace these.

| Task | Clear | Form | Readable | Looks | Cost | Custom HTML | `c-facts` | Notes |
|---|---|---|---|---|---|---|---|---|
| decision-ui | 3 | 3 | 2 | 2 | $0.70 | 13 classes (mockups) | 5 | A small HTML mockup per option, which is the right form. The reasons are the weak part: For / Against and Why / Strongest case / Would change my mind are `c-facts` rows holding prose. |
| explain-mechanism | 3 | 3 | 2 | 3 | $0.62 | 2 | 1 | Mermaid flow, Steps tied to the code, a timeline of pings. One `c-facts` (window, cap, margin) is closer to real attributes. A `c-compare` is used. |
| state-machine | 2 | 2 | 1 | 2 | $0.75 | 2 | 4 | Mermaid state diagram, then four `c-facts` lists of transitions in prose: the worst case of the pattern. The opening paragraph is dense with inline code. `<code>` inside a Card's text drew as separate boxes (see below). |
| plan | 3 | 2 | 2 | 2 | $0.75 | 3 | 1 (+ `c-risks`) | Goal / Change as `c-facts` prose at the top. The before / after table and the file tree work well. Risks as `c-risks` read as two prose columns. Six questions. |
| review | 3 | 3 | 3 | 3 | $1.27 | 6 | 0 | Findings with IDs and claim headings, a side-by-side reproduction, one Ask. The most expensive run (12 Bash calls checking git behaviour), which a review should be. |
| report | 3 | 3 | 3 | 3 | $0.41 | 7 | 0 | Rows with state, repo hue and duration; questions next to their track. |
| reply-short | 3 | 3 | 3 | 3 | $0.17 | | | Three short paragraphs, no visual. Right. |
| reply-compare | 3 | 3 | 2 | 3 | $0.28 | | | Two Cards side by side with `ok` / `bad` rows, then three cases. Long Card bodies. |

## What it says

- **The label/value problem is where the guide's examples put it.** The three pages that use `c-facts` for prose are decision (reasons), explanation (the state machine's transitions) and plan (goal and change): the patterns whose page examples show `dl.c-facts` for exactly those. Review and report have no `c-facts` example and use none.
- **Agents already go to level 4 when the task invites it.** The decision page drew a mockup per option without being told. Nothing on any page is interactive (level 5): no `script`, no controls besides Ask.
- **Mermaid is picked for the state machine and the flow,** which fits.
- **Costs are moderate:** $0.41 to $1.27 per page, $4.96 for the round.

## Found along the way

- **`<code>` in visual markup isn't caught.** The state-machine page wrote `<code>agentId</code>` inside a Card's text in `<c-visual>`. The strict check let it through and the lenient renderer drew each one as a separate box under the Card. The markup uses backticks for code. A separate fix: the check should flag HTML tags in component text.
- **Mermaid draws only in the Page panel.** In a tab opened on the pages origin the source shows as text. Score from the panel.
