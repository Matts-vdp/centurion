# Round 2 scores

The reworked guide (steps 2 to 5 of `docs/page-guide-plan.md`: the ladder of forms, claim-first rows, questions next to their content, patterns with forms that fit, the page frame, recipes). Opus at medium effort, subject `332408a`, run 2026-11-28. Draft scores by Claude from the Page panel at full width: decision, explanation and report in dark, plan and state machine in light. Review was read from source only. The user's scores replace these. Baseline scores are in brackets.

| Task | Clear | Form | Readable | Looks | Cost | Notes |
|---|---|---|---|---|---|---|
| decision-ui | 3 (3) | 3 (3) | 3 (2) | 2 (2) | $0.88 ($0.70) | Fetched the `option-switch` recipe and used it as written. Buttons follow the Ask's order, and B starts pressed. Reasons are claim-first Card rows instead of `c-facts` prose, and the Ask comes right after them. Weak spots: B's frame outlines every row as changed, so the outline stops showing what differs. The recommendation is also said three times. |
| explain-mechanism | 3 (3) | 3 (3) | 3 (2) | 3 (3) | $0.87 ($0.62) | Claim headings throughout and a `Linked` Code with cards for the window. There's a table for the two TTLs, a Mermaid flow of the six checks, and outcomes as Card rows. A hand-drawn SVG timeline is to scale, but its x positions were computed by hand instead of with the `lanes` approach. The header paragraph is dense. |
| state-machine | 3 (2) | 3 (2) | 2 (1) | 2 (2) | $0.91 ($0.75) | The worst baseline page is fixed. How a run is born is a table, early endings are claim-first Card rows, and the drain and turn end are Code. No `dl` at all. Left over: the 19-edge Mermaid state diagram is tangled, with small labels, and the header paragraph is heavy with inline code. It chose the cheaper form over the `state-walkthrough` recipe, which is allowed, but the diagram is where a walkthrough would have helped. |
| plan | 3 (3) | 3 (2) | 3 (2) | 2 (2) | $0.92 ($0.75) | Each of the five questions sits under the section it changes. The header names the count and says where they are. Before/after expert-row mockup, a resolver Column, a file Tree, steps with "done when" and order, risks as Card rows with their Asks. In the Today column every cell is `del`, so the column reads as grey strikethrough. |
| review | 3 (3) | 3 (3) | 2 (3) | 3 (3) | $1.09 ($1.27) | Same strong shape: verdict in the h1, findings as articles with IDs, a reproduction table, Code with marks, a "Not checked" section. **Regression:** the header ends with "Tell me which fixes to make" but the page has no Ask. The baseline had one. |
| report | 3 (3) | 3 (3) | 3 (3) | 3 (3) | $0.40 ($0.41) | The lede is three State lines (done, not done, needs you). Below it, a table with a State cell, and each question in the section about its track. Small inconsistency: T2 is "done" in the lede and "Question" in the table. |
| reply-short | 3 (3) | 3 (3) | 3 (3) | 3 (3) | $0.17 ($0.17) | Unchanged: a short answer, no visual. |
| reply-compare | 3 (3) | 3 (3) | 3 (2) | 3 (3) | $0.29 ($0.28) | One Row with both options and matching rows in the same order (same picture for each option), then a numbered list of when to use which. The Card bodies are one line instead of paragraphs. |

Totals: Readable went from 18 to 22 out of 24, Form from 22 to 24. Cost was $5.53 for the round ($4.96 for the baseline).

## What it says

- **The label/value problem is gone.** No page uses a `dl`, and none uses a removed class. Reasons, transitions, risks and outcomes are Card rows that lead with their claim, or tables. Those are the three pages where the baseline put prose in `c-facts`.
- **Questions moved to their content.** The plan's five Asks each sit under the section they change, and the report's three under their track. The decision's Ask sits right after the options. No page collects its questions at the bottom.
- **Level 5 appeared once, through a recipe.** Decision fetched `option-switch` (its second `visual_guide` call) and used it as written. No other page fetched a recipe. The state machine and the explanation picked cheaper or hand-made forms. For the explanation that worked; for the state machine the tangled diagram suggests the walkthrough would have been better.
- **Page cost went up by about 13 %.** The four pages that ran first cost $0.15 to $0.25 more each, with the same context size. The pages are a bit larger and have more parts (decision 12 KB instead of 9.6 KB, 12 Cards and a script). Report and review cost the same or less. The guide is about 300 words longer than at baseline, which is too little to explain it, so most of the extra is output.

## Worth changing next

1. **Review: an Ask for the page's own question.** The review pattern should say that "which fixes?" is an Ask (findings as multiple choice) next to the findings or at the verdict, not a sentence in the lede.
2. **Option switch: outline only what differs from today.** The recipe's Adapt says this, but B outlined every row. One line could say: when everything in a frame is new, outline the frame and not the rows.
3. **Dense ledes.** Three of six pages open with a paragraph of four or more sentences full of inline code. The writing rules could cap the lede at two sentences and move names into the sections below.
4. **Large state diagrams.** Above about 12 transitions, a Mermaid stateDiagram tangles. Two fixes would help: the explanation pattern could point there to a transitions table or the walkthrough, and the walkthrough's **Cheaper:** line could name that limit.
