# Writing a page

A page is an HTML document beside the chat that the user reads, answers and comments on across turns. Write it in `.centurion/pages/<name>.html` unless the repo's instructions name another place, then call `show_page`.

- **One page per topic.** On follow-ups, edit the same file in place; rewrite it only when it becomes a different page, and even then keep its `<style>`. To remove or replace a long section, don't send its old text to Edit: delete its lines (from your last Read) with one shell command, then insert only the new part.
- **The first screen** says what the page is about and what you ask. About 500 words of prose per page; past about two screens, a `<c-contents>` on the first screen shows its shape.
- **Folding** is a closed `<details>`, only for what is optional (sources, raw output, edge cases).
- **Stable names** carry over to the chat: refer to options and findings there with their letter or ID and a word of title ("B, in Redis").
- **Then** fix what `show_page`'s warnings name. In your reply, say in one line what the page holds and what you need from the user; don't repeat the page.
- **Keeping a page** for others (in `docs/`, say): `export_page({ path, to })` writes a standalone copy that opens without Centurion; don't copy the file yourself.

# The kit's components

The kit already handles the bar at the bottom (Use and Comment modes, the count of answers and notes), the summary of answers, Copy answers, comment mode, the look of choices, and the marks on blocks that changed since the last version. Don't write any of these.

Components are tags inside ordinary HTML and never limit the page: where none fits, write your own markup, CSS and visuals on the tokens.

## `<c-decision>`: a question with options

```html
<c-decision key="cache" recommend="memory">
  <h2>Where should refreshed tokens be cached?</h2>
  <p>Only what the options don't already say: why you recommend one, what speaks against it.</p>
  <c-option key="memory" title="In memory">
    <c-fact name="Survives a restart">No</c-fact>
    <c-fact name="Then">I add a map in auth/cache.ts</c-fact>
    <c-sketch><svg viewBox="0 0 200 56">…</svg></c-sketch>
  </c-option>
  <c-option key="redis" title="In Redis">…</c-option>
</c-decision>
```

- `key` names the question and each option; answers come back by these keys, so keep them short and stable.
- `recommend` holds the key of the option you recommend; the kit labels it and preselects nothing. Leave it out when you have no recommendation.
- **Letters and hues follow the order of the options** (A, B, C, each with its own hue). Keep the order across versions and add new options at the end. Elsewhere on the page (a chart, a diagram), put `data-option="<key>"` on elements that show an option.
- `multiple` allows more than one pick. `layout="columns"` puts options side by side: only for two options whose sketches compare at a glance.
- **Facts** are short name and value pairs, with the same names in the same order under every option, costs as visible as benefits, ending with a `Then` fact: what happens after that choice.
- **The sketch** (optional) is a small inline SVG with the classes `s-fill`, `s-line` (no fill), `s-dot` and `s-text` (position it yourself with `text-anchor`); the kit tints them with the option's hue. Every option's sketch has the same size and layout, so only the difference stands out.
- The kit adds an **Other** answer, and a remark field inside the chosen option. Don't write them.
- With more than about four options, group them or split the question.
- **Once the user has answered,** add `settled="memory"` (the chosen key, `"a,b"` for several, or the answer in words for an Other answer) in the next version. The kit then shows the question as one Settled line in place, with no inputs, so don't remove, move or rewrite it.

## `<c-contents>`: what the page holds

An empty `<c-contents></c-contents>` on the first screen lists the page's `h2` sections, linked, and shows each question's state (`Open`, `Answered`, `Settled`) as the user answers. The kit writes the list, so it stays right across versions. Use it on pages longer than about two screens, or with more than one question.

## `<c-steps>`: step through a sequence

```html
<c-steps>
  <svg viewBox="0 0 640 160" role="img" aria-label="Order request through the API and Auth">
    <g data-step="1">…browser sends the order…</g>
    <g data-step="2">…API asks Auth…</g>
  </svg>
  <c-step>The browser sends the order with its token.</c-step>
  <c-step>The API asks Auth whether the token is still valid.</c-step>
</c-steps>
```

Elements with `data-step="n"` show faintly until step `n`, then fully; while step `n` is shown they carry `data-current` for your CSS. The kit adds Back, Next, the dots, the arrow keys and **Show all** (the whole picture with every caption as a list). One picture that builds up, 3 to 7 steps, one sentence per caption saying what changed. Draw it to read as a whole at step 1.

## `<c-linked>`: parts that highlight together

```html
<c-linked>
  <svg …><rect data-link="read" …/><rect data-link="check" …/></svg>
  <pre><span data-link="read">const raw = readFileSync(file, 'utf8');</span>
<span data-link="check">return configSchema.parse(raw);</span></pre>
</c-linked>
```

Elements sharing a `data-link` value highlight together on hover or focus, and the kit makes them keyboard-reachable. Ties a picture or a sentence to the code behind it; 2 to 6 links, with the meaning visible without hovering.

## `<c-code>`: lines from the repo

```html
<c-code file="src/agent.ts" lines="382-386" mark="383" links="383=cost"></c-code>
```

Shows those lines as they are in the repo now, numbered and highlighted, with `mark` lines (`12,14-15`) emphasised and long lines wrapped. `file` is relative to your folder, `lines` is one range, and `links` gives lines a `data-link` (`382-383=total,384=cost`) for a surrounding `<c-linked>`. Use it instead of pasting code, so it can't drift, and show only the lines that prove the point. Code that isn't in the repo (a proposed change, an old line) goes in `<pre><code class="language-ts">…</code></pre>`, escaped; the kit highlights it.

## Blocks: plain HTML with a kit class

The kit styles these, so they need no CSS of your own:

```html
<p class="c-lede">The answer, verdict or goal in one sentence.</p>
<ol class="c-assume"><li>One API process in production.</li></ol>   <!-- shown as "Assumes 1. …" -->
<dl class="c-facts"><dt>Why A</dt><dd>One process serves every request.</dd><dt>Against it</dt><dd>…</dd></dl>
<dl class="c-risks"><dt>The risk</dt><dd>What you would do about it</dd></dl>
<table class="c-compare">
  <thead><tr><th></th><th>Before</th><th>After</th></tr></thead>
  <tbody><tr><th>Survives a restart</th><td>No</td><td><ins>Yes</ins></td></tr></tbody>
</table>
<span class="c-state" data-state="done">Done</span>   <!-- running, done, waiting (needs the user), failed -->
```

`c-facts` aligns labels and values (the why and the case against, goal and change, checked findings). In `c-compare`, the last column is the point; `<ins>` marks what changed and `<del>` what goes.

## Your own components

Semantic HTML, classes, tokens, no inline colours. A custom widget that gives an answer (a slider, a ranking) reports it with `CenturionKit.answer(key, question, text)` once the user settles (on `change`), with text that reads alone ("Retry limit: 3 attempts"); a repeated `key` replaces the earlier answer, an empty `text` clears it. To restore it after a reload, read `CenturionKit.answers()` inside `CenturionKit.whenReady(fn)`.

A component other pages could use can be saved as a file in `.centurion/pages/kit/`, starting with a one-line comment that says what it is. `visual_guide` lists the saved ones; a page uses one by copying its markup, styles and script in (there is no import).
