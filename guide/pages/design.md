# Designing a page

A good page explains its topic in the way that suits that topic, and looks calm doing it. The kit gives every page Centurion's colours, fonts, type scale and defaults for plain elements. Layout, components and visuals are yours, in the page's own `<style>`, built on the kit's tokens. The server adds the kit's stylesheet and scripts: no `<link>` or `<script>` for them.

## Reading order

Readers scan before they read. They take in the first lines of the page, then the first words of each block, down the left edge.
- **Answer first.** The first screen says what the page is about and what you need from the reader. Background comes after, if at all.
- **The first words carry the point.** Headings are claims or questions ("Resumed chats count their cost twice"), not topics ("Analysis", "How it works"). Read on their own, top to bottom, the headings tell the page's story; most readers read little else. Labels of fixed lists (Risks, Settled, Check by hand) are the exception. Each paragraph, row and list item starts with its point.
- **Show the shape of a long page.** When a page runs past about two screens, the first screen lists what follows: the sections, or the questions with their state (`Open`, `Answered`), linked to where they are. Readers stop when they can't see what's further down.
- **One idea per section,** in the order the reader needs them: what is true, why, what to do.
- **Make the important thing the most visible,** by size, weight and position, not colour or boxes. The rest steps back in `--text-2` and `--text-3`.

## Writing

Plain words, short sentences, active voice, sentence case everywhere. Numbers instead of adjectives ("3 of 12 calls", not "several"). Name each thing one way throughout the page. Cut filler ("it's worth noting", "in order to") and stacked hedges; mark each guess as a guess where it stands. Link files and code instead of describing where they are.

## Making disagreement easy

A page is for working something out with the user, not for convincing them. A well-made page is persuasive whether it is right or not, so make the weak points easy to find and to answer.
- **Assumptions in plain sight.** What your conclusion rests on that you didn't check (how something is deployed, who calls it, what the user wants) goes in a short numbered list where the reader meets the conclusion: right under it, not at the end. One line each, so the user can answer "2 is wrong: …".
- **A recommendation names its cost.** Next to why you recommend it: the strongest case against it, and what would make you choose differently, one line each.
- **Say how sure each claim is.** A finding either says how it was checked (a test, a log, a run, the code at a line) or is marked as a guess.
- **Stable names.** Everything the user may refer to has a short name that stays the same across versions: option letters (add new options at the end, never reorder), numbered assumptions and steps, IDs on findings and rows (`R1`, `T2`). In the chat, use the same names with a word of title ("B, in Redis"), so the user can answer in the same terms.

## Typography

- **Scale.** The kit sets body 15 px, `h1` 26, `h2` 18, `h3` 15, `small` 12.5. For other text use only 12.5, 13.5, 15, 18 or 21. One `h1` per page; `h2` per section.
- **Weights:** 400 for text, 500 for labels and emphasis, 600 for headings. No light weights, no bold paragraphs.
- **Colour levels:** `--text` for content, `--text-2` for secondary text and table headers, `--text-3` for meta (units, sources, captions).
- **Measure:** prose at 55 to 70 characters per line: `max-width: 62ch` on paragraphs, even when the column is wider.
- **Line height:** 1.6 for prose (the kit's default), 1.3 for headings, 1.4 for dense rows and captions.
- **Wrapping:** the kit sets `text-wrap: balance` on headings and `pretty` on paragraphs; keep them on your own titles and captions.
- **Mono** (`--mono`) only for code, paths, commands and identifiers. Tabular numbers are on by default, so columns of figures line up.

## Space and grouping

- **A 4 px grid.** Use 4, 8, 12, 16, 24, 32, 48, 64. Nothing in between.
- **Proximity groups, not boxes.** Space inside a group is at most half the space between groups: 4 to 12 px within a block, 16 to 24 between blocks, 48 to 64 between sections.
- **Separate in this order:** space; then a hairline (`1px solid var(--line)`) between rows of one list; then a surface (`--sunken`) only for an object the reader looks at or uses (code, a figure, a control). Never around a paragraph.
- **Align to a few edges.** Labels in one column (`grid-template-columns: max-content minmax(0, 1fr)`), values in the next. Indent only to show nesting.
- **Shape:** radius 6 for controls, 8 to 12 for figures. No shadows on anything that doesn't float.

## Colour

Colour always means something, and there are three meanings:
- **State:** `--running` (in progress), `--done`, `--waiting` (needs the user), `--failed`, each with a `-soft` background. State always comes with a word or a shape too, so it never rests on colour alone. A state is a dot with a word, not a coloured box.
- **Action:** `--accent` is for what the reader acts on: links (`--accent-text`), the one primary button (`--on-accent` on it), a chosen option (`--accent-line` outline). `--accent-soft` is the softest wash for something chosen or hovered. Never use the accent for headings, decoration or large fills.
- **Identity:** six hues tell apart the things a page names: repos, options, lanes, actors. Give each thing one hue and keep it everywhere on the page: in the text, the diagram and the chart. Set the hue with an attribute and colour with `var(--hue-bg)` (fills) and `var(--hue-fg)` (text and lines) inside it:
  - `data-repo="auth"` (the folder name) gives a repo the hue the app shows for it in the sidebar. Never pick a repo's hue yourself.
  - `data-option="redis"` gives an element the hue of that `<c-decision>` option (`data-option="cache:redis"` when two questions share an option key).
  - `data-hue="0"` to `"5"` for anything else (lanes, actors).
  Identity hues never mean good or bad.

Everything else is neutral: `--canvas` for the page, `--sunken` and `--raised` for objects, `--fill` and `--fill-2` for neutral shapes and tracks, `--line` for hairlines. Use only tokens, never hex values, so light and dark both work; `color-mix()` with tokens is fine.

## Layout

- **One column of 760 px:** `main { max-width: 760px; margin: 0 auto; }`. The panel beside the chat is about 500 to 600 px wide, so everything must also read well at 480 px. Pages are desktop only: no phone layouts.
- **Side by side only when the reader compares the two directly:** before and after, two options' sketches, a picture next to the three lines it explains. Use `repeat(auto-fit, minmax(240px, 1fr))` so pairs stack when the panel is narrow. Three columns only for very short items.
- **Wide things take the full column:** code, tables, diagrams. Nothing scrolls sideways except code you paste in a `<pre>`; `<c-code>` wraps long lines.
- Use `minmax(0, 1fr)` in grids, so long words and code can't push the layout wider.

## Diagrams

Draw them as inline SVG, made for this topic.
- **Size:** `<svg viewBox="0 0 640 220" style="width:100%; height:auto">`. Design the viewBox at about the width it shows (560 to 720), because text scales with it; a 12 px label in a 1200-wide viewBox becomes unreadable in the panel. Keep labels at 12 px or more in viewBox units.
- **Colours from tokens,** set in CSS classes: shapes `fill: var(--fill)` or an identity `-bg`, lines `stroke: var(--text-3)`, text `fill: var(--text-2); font: 500 12px var(--font)`. No colour attributes in the SVG.
- **Few words:** a label is one to three words. Explanations go in the caption or the text beside it.
- **Consistent:** one size per kind of node, one radius, one stroke width (1.5), equal gaps, aligned on a grid. Different sizes must mean something.
- **Direction means something:** flow left to right or top to bottom, time left to right. Arrows are one `<marker>` in `<defs>` with `orient="auto-start-reverse"`, ending a few px before the target. Label an edge only when the verb adds meaning.
- **Highlight one thing:** the path that matters in the accent or a state hue, the rest neutral; dim what doesn't apply with `opacity: 0.45`.
- **To scale or clearly not.** Lengths and areas that stand for amounts are proportional to them. When a picture isn't to scale, make the sizes equal so it can't be misread.
- **About 10 nodes at most.** Bigger systems get an overview and a detail diagram.

## Charts

- Bars start at zero, and their length is exactly proportional: compute the widths (`width: 42%`) from the real numbers.
- Label values directly, at the bar's end or in an aligned column, never in a legend; 2 or 3 axis ticks with the unit are enough.
- Neutral (`--fill-2`, `--text-3`) for context, one hue for the point the chart makes.
- Sort by value unless the order means something (time, steps).
- No pies with more than three parts, no 3D, no second axis.
- Plain HTML and CSS bars are often simpler than SVG.

## Interaction

Interaction helps when time or correspondence is the content: step through a sequence with `<c-steps>` (how a request flows, how a bug happens), tie a picture to its code with `<c-linked>`, toggle two states of one picture (before and after a fix), or offer a live input for a number the reader wants to try.

It hurts when it hides what the reader needs to compare (tabs between options), puts main content in accordions (`<details>` is for extras), or adds motion for its own sake (fade-ins on scroll). Many readers never click, so every interactive part needs a useful resting state: a toggle starts on the state that makes the point, a step-through's picture reads as a whole before the first Next (later steps show faintly, and Show all lists every caption). Everything that matters must be readable without hovering.

## Accessibility

- The tokens meet 4.5:1 contrast, `--text-3` included. Keep that: no text on `--fill-2`, no text below `opacity: 0.45`.
- Controls are real `<button>`, `<input>` and `<label>` elements, never clickable `<div>`s, so they work with the keyboard. The kit draws the focus ring; don't remove it.
- Transitions only on a change of state, 200 ms or less; the kit turns them off for reduced motion. Nothing moves on its own.
- Headings in order, a label for every control, button text that says what it does, `aria-label` on diagrams, `aria-hidden="true"` on decorative SVG.

## Instead of the usual agent look

| Don't | Do |
|---|---|
| A coloured left border or accent rail on a box | A heading and space; for state, a dot with a word |
| A card around every block | Space and hairlines; a surface only for code, figures and controls |
| A grid of cards with short paragraphs, findings included | Aligned rows (label, fact) for points that compare; a diagram for points that connect |
| Stat tiles opening the page | The answer in a sentence; numbers inline, or in a chart drawn to scale |
| Uppercase or letter-spaced labels, eyebrows | A sentence-case heading or a `--text-3` label |
| `01 / 02 / 03` on things that aren't a sequence | Plain headings; numbers only for a real order |
| Emoji or an icon per heading | Nothing, or a state dot with a word |
| Gradients, glows, glass, heavy shadows | Flat surfaces from the tokens |
| Accent fills, dark filled boxes | `--accent-line` outline or `--accent-soft` wash; `--sunken` at most |
| A summary, the body and a recap saying the same | Say it once, first |
| A pill on every row | Plain `--text-2` text |
| A source line under every point | One quiet line of sources at the end |

## Before calling `show_page`

1. The first screen says what the page is about and what you ask, and on a long page lists what follows.
2. Read only the headings: they tell the story. Every block starts with its point; no paragraph over 3 sentences.
3. Assumptions sit under the conclusion they support; a recommendation names what speaks against it; guesses are marked.
4. Each idea has the form that fits it, with a visual made for the topic where it explains better.
5. Diagrams and charts are to scale (or equal sizes), on tokens, with short labels.
6. Every colour is state, action or identity; each named thing keeps its hue (`data-repo`, `data-option`).
7. Groups come from space; boxes only around objects.
8. It reads at 480 and at 760 px, and without clicking anything.
9. Each choice says what happens next; none is preselected.
10. Nothing is said twice.
