# The kit's components

The kit handles what every page repeats: the bar at the bottom (Use and Comment modes, the count of answers and notes), the summary of answers, Copy answers, comment mode, the look of choices, and the marks on blocks that changed since the last version. Don't write any of these.

Its components are tags inside ordinary HTML. **They never limit the page.** Where none of them fits, write your own markup, CSS and visuals on the tokens; most of a good page is your own. Components saved earlier in `.centurion/pages/kit/` are listed by `page_guide`; reuse them when they fit.

## `<c-decision>`: a question with options

```html
<c-decision key="cache" recommend="memory">
  <h2>Where should refreshed tokens be cached?</h2>
  <p>Only what the options don't already say.</p>
  <c-option key="memory" title="In memory">
    <c-fact name="Survives a restart">No</c-fact>
    <c-fact name="Then">I add a map in auth/cache.ts</c-fact>
    <c-sketch><svg viewBox="0 0 200 56">…</svg></c-sketch>
  </c-option>
  <c-option key="redis" title="In Redis">…</c-option>
</c-decision>
```

- `key` names the question and each option; answers come back by these keys. Keep them short and stable across versions.
- `recommend` holds the key of the option you recommend. The kit shows it as a label; nothing is preselected. Say why in the `<p>` when it isn't obvious. Leave `recommend` out when you have no recommendation; don't invent one.
- **Hues follow the order of the options:** the first option gets `--id-0-bg` / `--id-0-fg`, the second `--id-1-…`, and so on (the option also carries `data-hue="0"`). Use the same hues when the page shows those options again, in a chart or a diagram, so the user recognises them.
- `multiple` lets the user pick more than one. `layout="columns"` puts options side by side; use it only for two options whose sketches compare at a glance, since columns get cramped in the panel. Rows are the default.
- **Facts** are short name and value pairs. Give every option the same names in the same order, so they read across. Make costs as visible as benefits. End with what happens after that choice, as a fact named `Then`.
- **The sketch** is optional: a small inline SVG for decisions where a picture of each option helps (where data goes, what a structure looks like). Use the classes `s-fill`, `s-line`, `s-dot` and `s-text`; the kit tints them with the option's identity hue. `s-line` has no fill; position `s-text` yourself (`text-anchor`). Draw every option's sketch at the same size and layout, so only the difference stands out.
- The kit adds an **Other** answer and a remark field inside the chosen option. Don't write them.
- Up to about six options, in a sensible order.

## `<c-steps>`: step through a sequence

```html
<c-steps>
  <svg viewBox="0 0 640 160" role="img" aria-label="Order request through the API and Auth">
    <g data-step="1">…browser sends the order…</g>
    <g data-step="2">…API asks Auth…</g>
    <g data-step="3">…Auth refreshes the token…</g>
  </svg>
  <c-step>The browser sends the order with its token.</c-step>
  <c-step>The API asks Auth whether the token is still valid.</c-step>
  <c-step>Auth finds it expired, so it refreshes it first.</c-step>
</c-steps>
```

Elements with `data-step="n"` stay ghosted until step `n` (counting from 1), then stay visible; while step `n` is shown they also carry `data-current`, so your CSS can emphasise them. The arrow keys move between steps. The `<c-step>` captions are shown one at a time, in order. The kit adds Back, Next and the dots. Use it for one picture that builds up; 3 to 7 steps; one sentence per caption that says what changed.

## `<c-linked>`: parts that highlight together

```html
<c-linked>
  <svg …><rect data-link="read" …/><rect data-link="check" …/></svg>
  <pre><span data-link="read">const raw = readFileSync(file, 'utf8');</span>
<span data-link="check">return configSchema.parse(raw);</span></pre>
</c-linked>
```

Elements sharing a `data-link` value highlight together when one is pointed at or focused; the kit makes them reachable with the keyboard. Use it to tie a picture, a chart or a sentence to the code behind it. Keep the links few (2 to 6) and the meaning visible without hovering.

## `<c-code>`: lines from the repo

```html
<c-code file="src/agent.ts" lines="382-386" mark="383" links="383=cost"></c-code>
```

Shows those lines as they are in the repo now, numbered, with `mark` lines emphasised. `file` is relative to your folder (the repo root you work in). `lines` is one range; `mark` is a list (`12,14-15`). The optional `links` gives lines a `data-link` (`382-383=total,384=cost`), so they take part in a surrounding `<c-linked>`. Use it instead of pasting code, so it can't drift; show the few lines that prove the point, not the whole function. Paste code only for code that isn't in the repo (a proposed change).

## Your own components

Write them like the kit's: semantic HTML, classes, tokens, no inline colours. When a custom widget gives an answer (a slider, a ranking, a drag-to-sort), report it with `CenturionKit.answer(key, question, text)`: it reaches the chat and Copy answers like a decision's answer, a repeated `key` replaces the earlier one, and an empty `text` clears it. Report once the user settles on a value (on `change`, not on every `input`), with text that reads on its own ("Retry limit: 3 attempts"). To restore the widget after a reload, read `CenturionKit.answers()` inside `CenturionKit.whenReady(fn)`. A component you made that other pages could use may be saved to `.centurion/pages/kit/`.
