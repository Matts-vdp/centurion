# Designing HTML

For HTML you write yourself: a page. The kit gives every page Centurion's colours, fonts, type scale and defaults for plain elements; the server adds its stylesheet and scripts (no `<link>` or `<script>` for them). Layout, components and visuals are yours, in the page's own `<style>`, built on the kit's tokens.

## Typography

- **Sizes:** the kit sets body (15 px) and headings. Your own text uses only 12.5, 13.5, 15, 18 or 21 px. One `h1`; an `h2` per section.
- **Weights:** 400 for text, 500 for labels and emphasis, 600 for headings. No light weights, no bold paragraphs.
- **Colour levels:** `--text` for content, `--text-2` for secondary text and table headers, `--text-3` for meta (units, sources, captions).
- **Measure:** `max-width: 62ch` on paragraphs, even in a wider column. Line height 1.4 for dense rows and captions.
- **Mono** (`--mono`) only for code, paths, commands and identifiers. Figures are tabular by default.

## Space and grouping

- **A 4 px grid:** 4, 8, 12, 16, 24, 32, 48, 64, nothing in between.
- **Proximity groups, not boxes:** 4 to 12 px within a block, 16 to 24 between blocks, 48 to 64 between sections.
- **Separate in this order:** space; then a hairline (`1px solid var(--line)`) between rows of one list; then a surface (`--sunken`) only for an object the reader looks at or uses (code, a figure, a control). Never around a paragraph.
- **Align to a few edges:** labels in one column (`grid-template-columns: max-content minmax(0, 1fr)`), values in the next. Indent only for nesting.
- **Shape:** radius 6 for controls, 8 to 12 for figures. No shadows on anything that doesn't float.

## Colour

Colour always means one of three things:
- **State:** `--running`, `--done`, `--waiting` (needs the user), `--failed`, each with a `-soft` background. A state is a dot with a word (`span.c-state`), never colour alone and never a coloured box.
- **Action:** `--accent` for what the reader acts on: links (`--accent-text`), the one primary button (`--on-accent` on it), a chosen option (`--accent-line` outline), and `--accent-soft` as the softest wash for chosen or hovered. Never for headings, decoration or large fills.
- **Identity:** six hues tell apart the things a page names (repos, options, lanes, actors), set with `data-repo`, `data-option` or `data-hue` (below). One hue per thing, the same in text, diagram and chart. Never pick a repo's hue yourself. Identity hues never mean good or bad.

Everything else is neutral: `--canvas` for the page, `--sunken` and `--raised` for objects, `--fill` and `--fill-2` for neutral shapes and tracks, `--line` for hairlines. Only tokens, never hex values, so light and dark both work; `color-mix()` with tokens is fine.

## Hues on your own elements

Inside an element with one of these attributes, `var(--hue-bg)` fills shapes and `var(--hue-fg)` colours text and lines (SVG included):
- `data-repo="auth"`: the repo's hue from the app (the folder name). Use it on every repo name, bar or lane.
- `data-option="redis"`: that option's hue; `data-option="cache:redis"` when two questions share an option key.
- `data-hue="0"` to `"5"`: for anything else (lanes, actors).

```html
<span class="repo" data-repo="auth">auth</span>
<style>.repo { color: var(--hue-fg); }</style>
```

## Layout

- **One column:** `main { max-width: 760px; margin: 0 auto; }`. The panel is about 500 to 600 px wide, so everything must also read there (`show_page` checks the layout at 520 px too). Desktop only: no phone layouts.
- **Side by side only for a direct comparison** (before and after, two sketches, a picture next to the lines it explains), with `repeat(auto-fit, minmax(240px, 1fr))` so pairs stack when narrow. Three columns only for very short items.
- **Code, tables and diagrams take the full column.** Nothing scrolls sideways except pasted `<pre>`; `<c-code>` wraps.
- `minmax(0, 1fr)` in grids, so long words and code can't widen the layout.

## Diagrams

Inline SVG, made for this topic.
- **Size:** `<svg viewBox="0 0 640 220" style="width:100%; height:auto">`, with the viewBox about as wide as it shows (560 to 720), since text scales with it. Labels at 12 px or more in viewBox units.
- **Colours from tokens in CSS classes:** shapes `fill: var(--fill)` or an identity `-bg`, lines `stroke: var(--text-3)`, text `fill: var(--text-2); font: 500 12px var(--font)`. No colour attributes in the SVG.
- **Labels of one to three words;** explanations go in the caption or the text.
- **Consistent:** one size per kind of node, one radius, stroke width 1.5, equal gaps on a grid. Different sizes must mean something.
- **Direction means something:** flow left to right or top to bottom, time left to right. One arrow `<marker>` in `<defs>` with `orient="auto-start-reverse"`, ending a few px before the target. Label an edge only when the verb adds meaning.
- **Highlight one thing:** the path that matters in the accent or a state hue, the rest neutral; dim what doesn't apply with `opacity: 0.45`.
- **To scale or clearly not:** lengths that stand for amounts are proportional; otherwise sizes are equal.
- **About 10 nodes at most;** bigger systems get an overview and a detail diagram.

## Charts

- Bars start at zero with widths computed from the real numbers (`width: 42%`). Plain HTML and CSS bars are often simpler than SVG.
- Values labelled directly, never in a legend; 2 or 3 axis ticks with the unit.
- Neutral (`--fill-2`, `--text-3`) for context, one hue for the point the chart makes.
- Sorted by value unless the order means something (time, steps).
- No pies over three parts, no 3D, no second axis.

## Interaction

Use it when time or correspondence is the content: `<c-steps>` for a sequence, `<c-linked>` to tie a picture to its code, a toggle between two states of one picture, a live input for a number the reader wants to try. Not for hiding what the reader compares (tabs between options), main content in accordions, or motion for its own sake. Many readers never click: every interactive part has a resting state that makes the point, and nothing that matters needs hovering.

## Accessibility

- No text on `--fill-2` or below `opacity: 0.45` (the tokens keep 4.5:1 contrast otherwise).
- Real `<button>`, `<input>` and `<label>` elements, never clickable `<div>`s. Keep the kit's focus ring.
- Transitions only on a change of state, 200 ms or less. Nothing moves on its own.
- Headings in order, a label for every control, button text that says what it does, `aria-label` on diagrams, `aria-hidden="true"` on decorative SVG.
