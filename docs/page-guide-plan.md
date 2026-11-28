# The page guide: choosing the right form

The guide (`guide/`, served by `visual_guide`) is what makes pages and visuals good or bad. This plan reworks it so agents pick the best form for each piece of content, from a sentence to an interactive mockup, instead of defaulting to the few kit blocks the examples show.

## 1. Where we are

Pages work, but most of them look alike: a lede, a `dl.c-facts` or two, a `<c-visual>` and a table. Recent pages in `.centurion/pages/` have 4–5 `dl.c-facts` for every 1–2 `<c-visual>` blocks, and the facts lists hold arguments, not values ("Colour: The bar used `--sunken` … so it read as a hole"). They are hard to read:

- **The labels are topics** ("Weight", "Mode", "Line"), so scanning the left column tells the reader nothing. The point of each row is buried in its value.
- **The values are prose** in a grid built for short lookups.
- **There is no tone.** "For" and "Against" look the same as a neutral detail.

The visual-blocks refactor (`docs/visual-blocks-plan.md`) unified the components inside `<c-visual>` between replies and pages, but pages kept a second, page-only vocabulary: the CSS classes `c-lede`, `c-facts`, `c-risks`, `c-assume`, `c-compare` and `c-state`. The guide steers agents to them:

- `guide/page.md` presents them as ready-made blocks, and every pattern's skeleton spells them out while the custom part is a comment (`<!-- the mechanism, drawn or stepped through -->`). Agents copy what is spelled out.
- `guide/writing.md` (Never list) suggests "aligned rows (label, fact)" instead of card grids, and `guide/html.md` (Space and grouping) shows the label column grid.
- `guide/html.md` and `prompts/visuals.md` allow HTML "only when" the components can't draw it, so custom work reads as the exception.
- They are the cheapest path: plain HTML the model already knows, which no check can reject.

So the guide pushes toward a narrow set of pre-made blocks. It should push toward neither those nor custom HTML, but toward the best form for the content.

## 2. Goals

The guide has two jobs:

1. **How to make a page and what is available:** the mechanics, the components and the kit.
2. **How to design a page that explains clearly:** UX and UI practice, condensed so the agent doesn't need to research it, so that following the guide gives a readable, good-looking page that makes the user understand the problem and the question.

Within that:

- **No push either way.** The goal is the best representation, not custom work for its own sake. A Mermaid diagram that says it is better than a hand-drawn SVG that costs ten times the tokens. An interactive mockup is better than three static ones when the reader needs to switch between options.
- **Concepts to hold on to:** a small decision model and a few principles, not a long rulebook.
- **Shortcuts:** components and recipes that make common forms cheap, at every level, custom included.
- **Not longer than today.** The page target now sends about 4,000 words (writing, components, html, page and a pattern). The rework should stay at or under that.

## 3. Decisions

- **One vocabulary.** The page-only classes go. What is still useful becomes a real component in `src/visual.ts`, usable in replies and pages alike (4.5). Everything else is plain HTML, styled well by default.
- **`c-facts`, `c-risks` and `c-compare` are removed**, along with the legacy page tags (`c-decision`, `c-option`, `c-fact`, `c-sketch`, `c-steps`, `c-step`, `c-linked`, `c-code`). Saved pages that use them lose their styling; that is accepted. Comparisons use plain tables.
- **The guide teaches a choice, not a default** (4.1). Examples show more than one level for the same kind of content.
- **Guide changes are measured.** Each change is checked against a fixed set of tasks before and after (section 5).

## 4. Design

### 4.1 The decision model: a ladder of forms

| Level | Form | Cost | Carries |
|---|---|---|---|
| 1 | Words: a sentence, a list, a plain table | lowest | single facts, short sequences, attributes, comparisons by property |
| 2 | Components: Card rows, Steps, Code, Bars, Ask | low | findings, pros and cons, evidence, a stepped mechanism, choices |
| 3 | Mermaid | low | relationships whose layout is the hard part: sequences, state machines, data models, flows with loops |
| 4 | Custom static: an SVG or HTML figure, a mockup to scale | medium | spatial things, UIs, layouts, the same picture per option |
| 5 | Interactive: switch options in a mockup, step through a state, try an input | high | state spaces or option sets too large to show at once, a parameter whose effect the reader should feel |

**The rule:** go up a level only when the level below loses something the reader needs:

- **the shape:** the content is spatial, a layout or a UI, and words describe what a picture shows;
- **the comparison:** options must line up so only the difference changes;
- **the exploration:** there are too many states to show statically, or the reader learns by trying.

A page mixes levels. A typical decision page might be a lede, a Mermaid flow for context, Card rows for the reasons, and one interactive mockup for the question itself. The guide says how to judge, then trusts the agent.

The same ladder holds in replies, where level 4 and 5 are ```html blocks. `prompts/visuals.md` and the HTML section get reworded from "only when the components can't" to the rule above.

### 4.2 The guide's parts

What `visual_guide` returns for a page, in this order:

1. **Making a page** (`page.md`, mechanics, short): the file, `show_page` and its checks, Ask and answers, `c-contents`, versions, export, saved components.
2. **Principles** (`writing.md`, reworked, shared with replies): see 4.3.
3. **Choosing a form** (new, shared): the ladder, and a table of content shapes with good forms at each level (4.4).
4. **The toolbox:** the components reference (`components.md`, still generated from `src/visual.ts`), the HTML design rules (`html.md`: tokens, type, space, colour, diagrams, charts, interaction, accessibility) and the recipes (4.6).
5. **The pattern** (`patterns/*.md`): what the reader needs from that kind of page, with examples at more than one level (4.7).

Shared parts are still sent once per conversation (`Manager.guideSent`). Recipes may be sent by name instead of all at once, if their size calls for it (open question 8.2).

### 4.3 Principles

Condensed from established practice: NN/g (scanning patterns, inverted pyramid, progressive disclosure), Material 3 and Apple HIG (list items with a headline and supporting text, hierarchy, spacing), Tufte (data-ink, small multiples, to scale) and Anthropic's own artifact design guidance. Each principle is one line, with a short bad / good pair where it helps. Most of today's `writing.md` stays; what changes:

- **Claim first, evidence under it.** A row, card or item leads with what is true; its evidence is the quieter second line. This replaces "aligned rows (label, fact)".
- **Label/value lists only for attributes:** short labels, values under a line (`Branch`, `Took`, `Retry limit`). Anything with an argument is a claim with evidence.
- **Tone shows the balance.** Pros, cons and risks carry their tone and icon, so the reader sees the balance before reading.
- **The same picture per option,** only the difference changed (small multiples).
- **One idea per figure,** captioned with what it shows.
- **Progressive disclosure:** the resting state holds what the reader needs to decide; detail folds or sits on a second line.
- **Cost-aware:** the cheapest form that carries the shape (the ladder).
- **A question sits with what it asks about.** Each `Ask` comes right after the explanation, figure or option it depends on, so the user answers while the context is in view, not after scrolling back up. The page's first screen says what is asked (`<c-contents>` lists the open questions and links to them). Only a question that belongs to no section, such as what to do next, goes at the end. There is no "Open questions" section that collects them all.

The Never list stays, minus the entries that pointed at kit blocks.

### 4.4 Content shapes

One table in the "Choosing a form" part, about 12 rows. Each row names a shape and its good forms by level, for example:

| Shape | Words | Components | Mermaid | Custom / interactive |
|---|---|---|---|---|
| Options with trade-offs | a table by property | Card rows per option, `ok` / `bad` | — | the same mockup per option; a switch between them |
| How a request flows | numbered list | Steps over a Row of Cards | sequence diagram | a stepper that highlights each hop |
| A state machine | — | — | stateDiagram | a widget that fires events and shows the state |
| A UI change | — | — | — | before / after mockups, or one mockup with a toggle |
| Numbers that compare | inline numbers | Bars | — | a chart with a slider for the input |
| Findings | — | Card rows: claim, evidence, tone | — | — |

### 4.5 Components: promoted and removed

| Class | Becomes |
|---|---|
| `span.c-state` | a `State` component (a dot and a word). The renderer and `c-contents` already use the class internally; it stays as their implementation. |
| `ol.c-assume` | an `Assumes` component (numbered, one line each, "Assumes 1. …"), since stating assumptions is a principle the guide asks for. |
| `p.c-lede` | default typography: the first paragraph after a page's `h1` gets the lede style, no class. |
| `dl.c-facts` | removed. A plain `dl` gets good default styles for real attributes. |
| `dl.c-risks` | removed. Risks are Card rows with `tone="warn"`. |
| `table.c-compare` | removed. Plain tables, with good default styles including `ins` and `del`. |

`kit/page.css` gets solid defaults for plain semantic HTML (`table`, `dl`, `ol`, `blockquote`, `figure`, `figcaption`, `ins`, `del`), so level 1 looks good without classes. `kit/kit.js` drops the legacy components and `kit/bridge.js` its legacy note targets.

### 4.6 Recipes

Worked custom pieces the agent adapts rather than invents, so levels 4 and 5 have shortcuts too. A first set of four to six:

- an option mockup with a switch between options (the decision page's centrepiece);
- a state walkthrough: a small machine the reader steps through, with the current state highlighted;
- before / after to scale (sizes, timings);
- a timeline or lanes (tracks, durations);
- an annotated mockup (numbered callouts tied to findings).

Each is a short, token-light snippet on the kit's tokens, with a line on when it fits. They live as files in `guide/recipes/` and use the same mechanism as the saved components in `.centurion/pages/kit/`, which is how the set grows: a good figure an agent made once can be saved and reused.

### 4.7 Patterns

Each pattern keeps its shared sections (opens with, body, ends with, pitfalls) and its reply section. The page section changes:

- **No single skeleton.** A minimal page frame (head, `main`, `h1`, lede) appears once in `page.md`. Each pattern instead shows what its page needs and two or three examples at different levels: for a decision, Card rows for reasons at level 2 and the option-switch recipe at level 5.
- **No kit blocks in the examples** beyond the components that remain.
- **Questions where they belong.** The shared sections now teach agents to collect questions at the end: plan's "Ends with: open questions", decision's "Ends with: the question itself", and the decision and plan skeletons that put every `Ask` together after the content. Rewrite them so each question follows its section (a plan's step or risk, a decision's options, a review's finding). "Ends with" keeps only the next step or the one question that belongs to no section. In the baseline, the plan page collects six questions at the bottom, while the report page puts each next to its track and reads better.

### 4.8 Checks

`src/pagecheck-text.ts`:

- The removed classes and legacy tags get one warning each that names the replacement ("`dl.c-facts` is gone: a claim with evidence is a Card row; a plain `dl` is for short attributes").
- A plain `dl` whose values run past about a line gets a warning pointing to Card rows.
- The legacy tag rules (`c-decision` keys, `c-option`, `c-fact` names, `recommend`, `settled`) go with the tags.
- The design guardrails stay (tokens, no gradients, uppercase or left borders, prose budgets). No check pushes toward a level.

## 5. Evaluation

Guide changes are prompt engineering, so they are measured, not guessed.

- **Tasks:** a fixed set of six to eight, run on this repo so the content is real: a decision between UI options, a bug explanation, a state machine, a multi-repo plan, a code review, a round report, and one short explanation that should stay at level 1–2.
- **Runs:** each task as a page request to a fresh chat on a test manager (separate config, port and state file), one model, tiny prompts. Output pages are kept in `docs/mockups/guide-evals/<round>/`.
- **Rubric,** scored per page by the user, with Claude's notes beside it:
  - Within ten seconds, is it clear what the page is about and what is asked?
  - Can each question be answered without scrolling back to its context? (Part of Readable.)
  - Did the agent pick the right level for each piece of content, neither cheaper nor more expensive than needed?
  - Is it readable and consistent with `docs/ui-design.md`, in light and dark, at panel width and full screen?
  - What did the page cost in tokens and turns?
- **Baseline first:** score the current guide before changing anything, then score each step of section 6 against it.

## 6. Steps

1. **Eval set and baseline** (done). Write the tasks and the rubric, run them on the current guide, and score them.
2. **Kit and components** (done). Add `State` and `Assumes` to `src/visual.ts` (parser, renderer, `visual.css`, the generated reference). Lede and plain-HTML defaults go in `page.css`. Remove the legacy components from `kit.js` and `bridge.js` and the dropped classes from `page.css`. Update `pagecheck-text.ts` (4.8) and the tests (`test:visual`, `test:pages`, `test:bake`).
3. **Principles and choosing a form** (done; the ladder and the shapes table went into `writing.md` instead of a new part, to keep the size down). Rework `writing.md` (4.3), add the ladder and the shapes table (4.1, 4.4), and reword `html.md`'s opening and `prompts/visuals.md` to match.
4. **Recipes** (done). Write the first set (4.6) and wire them into `visual_guide`. Five recipes in `guide/recipes/` (option-switch, state-walkthrough, before-after-to-scale, lanes, annotated-mockup), each with **Fits:**, **Cheaper:**, the HTML and **Adapt:**. The HTML part lists them by name; `visual_guide({ recipe })` returns them in full. The option switch only shows: its answer is an `Ask` right after it, in the same order so the letters match.
5. **Patterns** (done, with step 3; `scripts/guide-size.mjs` measures the result). Rewrite the page sections (4.7) and move the page frame to `page.md`.
6. **Second eval round** (run and scored: `docs/mockups/guide-evals/round-2/scores.md`. Form went from 22 to 24 and Readable from 18 to 22, out of 24 each. No `dl` or removed classes, and questions sit next to their content. The decision page used the option-switch recipe. Pages cost about 13 % more. Four follow-ups are listed there; not yet adjusted). Run and score again. Adjust, and repeat on the weakest pattern if needed.
7. **Docs.** `docs/ui-design.md` gets the label/value and claim-first rules. CLAUDE.md's pages and visual sections lose the removed classes and gain recipes.

Steps 2 and 3 can run in parallel; 4 and 5 depend on 3.

## 7. Risks

- **Custom work costs tokens and can go wrong.** A bad custom figure is worse than a plain component. The ladder's "only when the level below loses something", the recipes, and the eval's cost column keep this in check.
- **Small-sample evals.** Six to eight pages per round says little about variance. Run the weakest task twice, and treat the result as direction, not proof.
- **Guide length creep.** Recipes and examples add up. Measure each part's size and keep the page target at or under today's.
- **Replies change too.** `writing.md` and the ladder are shared, so reply visuals shift as well. The eval set includes reply tasks to catch regressions.

## 8. Open questions

1. Should `Assumes` be a component or a principle with a plain `ol`? A component makes the "Assumes 1." form and stable numbering reliable, but it is one more element.
2. ~~Are recipes sent with every page guide, or listed by name and fetched with `visual_guide({ recipe })`?~~ Listed by name with the HTML part (about 100 words); the five together are about 1,600 words, too many to send every time.
3. Does the lede stay page-only typography, or does a reply get the same first-paragraph style?
