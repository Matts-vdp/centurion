# Designing HTML

## HTML blocks in replies

An HTML block is levels 4 and 5 of choosing a form: your own figure or mockup, or an interaction such as a switch between options or a slider that changes a result. Use it when components or Mermaid would lose the shape, the comparison or the exploration. The writing guide's **Never** list still applies.

Write an HTML fragment in a `` ```html id=… `` fence, with a short id unique in the turn. Keep each block within 64 KiB and make it fit the transcript's width. The frame already has the kit: its tokens, fonts and defaults for plain elements; build on them. Inline styles, scripts, SVG and data images work offline. File and expert links open through Centurion. Use `<c-visual>` to mix in components such as Cards or Steps. Use a separate visual block for Ask and file-backed images.

## Typography

- **Sizes:** the kit sets body (15 px) and headings. Your own text uses only 12.5, 13.5, 15, 18 or 21 px. On a page, use one `h1` and an `h2` per section.
- **Weights:** 400 for text, 500 for labels and emphasis, 600 for headings. No light weights, no bold paragraphs.
- **Colour levels:** `--text` for content, `--text-2` for secondary text and table headers, `--text-3` for meta (units, sources, captions).
- **Measure:** `max-width: 62ch` on paragraphs, even in a wider column. Line height 1.4 for dense rows and captions.
- **Mono** (`--mono`) only for code, paths, commands and identifiers. Figures are tabular by default.

## Space and grouping

- **A 4 px grid:** 4, 8, 12, 16, 24, 32, 48, 64, nothing in between.
- **Proximity groups, not boxes:** 4 to 12 px within a block, 16 to 24 between blocks, 48 to 64 between sections.
- **Separate in this order:** space; then a hairline (`1px solid var(--line)`) between rows of one list; then a surface (`--sunken`) only for an object the reader looks at or uses (code, a figure, a control). Never around a paragraph.
- **Align to a few edges.** Rows lead with their claim at the left edge, with the evidence under it in `--text-2`. A label column (`grid-template-columns: max-content minmax(0, 1fr)`) is only for short attributes. Indent only for nesting.
- **Shape:** radius 6 for controls, 8 to 12 for figures. No shadows on anything that doesn't float.

## Colour

Colour always means one of three things:
- **State:** `--running`, `--done`, `--waiting` (needs the user), `--failed`, each with a `-soft` background. A state is a dot with a word (the `State` component), never colour alone and never a coloured box.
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

- **One column:** a reply figure fits the available width; a page uses the frame's 760 px `main`. The panel is about 500 to 600 px wide, and `show_page` checks at 520 px too.
- **Side by side only for a direct comparison** (before and after, two sketches, a picture next to the lines it explains), with `repeat(auto-fit, minmax(240px, 1fr))` so pairs stack when narrow. Three columns only for very short items.
- **Code, tables and diagrams take the full column.** Nothing scrolls sideways except pasted `<pre>`; `Code` in a `<c-visual>` wraps.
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

Use `Steps` for a sequence and `Linked` to tie a picture to its code. Your own controls fit when the reader learns by trying: a switch above one mockup (the recommended option shown first), a stepper through states (the current one highlighted and named), a live input (the result updates, with its unit). The resting state explains on its own, and the text says what the control changes. Keep the script short and inline.

On a page, an element of your own can be an option: `data-choice="alerts:b"` on a mockup, a figure or a column makes it option B of `<Ask key="alerts">`. It gets the letter, is selected by a click, and the Ask draws no row for it, so each option shows once (the `Choice` keeps its key and title for the answer). In a reply, an HTML block can't answer: give the options a `Choice` each.

## Accessibility

- No text on `--fill-2` or below `opacity: 0.45` (the tokens keep 4.5:1 contrast otherwise).
- Real `<button>`, `<input>` and `<label>` elements, never clickable `<div>`s. Keep the kit's focus ring.
- Transitions only on a change of state, 200 ms or less. Nothing moves on its own.
- Headings in order, a label for every control, button text that says what it does, `aria-label` on diagrams, `aria-hidden="true"` on decorative SVG.
