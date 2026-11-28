# Writing a page

A page is an HTML document beside the chat that the user reads, answers and comments on across turns. Write it in `.centurion/pages/<name>.html` unless the repo's instructions name another place, then call `show_page`.

- **One page per topic.** On follow-ups, edit the same file in place; rewrite it only when it becomes a different page, and even then keep its `<style>`. To remove or replace a long section, don't send its old text to Edit: delete its lines (from your last Read) with one shell command, then insert only the new part.
- **The first screen** says what the page is about and what you ask. About 500 words of prose per page; past about two screens, a `<c-contents>` on the first screen shows its shape.
- **Folding** is a closed `<details>`, only for what is optional (sources, raw output, edge cases).
- **Stable names** carry over to the chat: refer to options and findings there with their letter or ID and a word of title ("B, in Redis").
- **Then** fix what `show_page`'s warnings name. In your reply, say in one line what the page holds and what you need from the user; don't repeat the page.
- **Keeping a page** for others (in `docs/`, say): `export_page({ path, to })` writes a standalone copy that opens without Centurion; don't copy the file yourself.

## Visuals on a page

Put the markup from the visual components reference directly inside `<c-visual>…</c-visual>`. The server wraps the markup for the browser. Use `Code` with a verbatim excerpt and its starting line. The server checks file links, excerpts and images against your folders.

Use Mermaid when layout is the hard part, such as a sequence, a state machine, a data model, or a flow with loops or more than about eight nodes. Use components or hand-drawn SVG for small comparisons where the same parts should line up across options.

Write the Mermaid source in `<pre class="mermaid">`. Use a diagram type on the first line of the source and escape HTML characters in the diagram text, including `&lt;` for `<` and `&amp;` for `&`. The Page panel draws it. Open the page there before exporting so the copy can include the SVGs.

```html
<pre class="mermaid">sequenceDiagram
  Browser-&gt;&gt;API: Request order
  API-&gt;&gt;Cache: Look up order
  Cache--&gt;&gt;API: Return order</pre>
```

Keep each `Ask` key unique across the page and stable across versions. Answers and notes come back through the page chips. Sent answers fold in the panel, and **Change** opens them again. When an answer is settled, keep the question in place and add `settled="memory"`, `settled="memory,redis"` or the answer in words. The question becomes a Settled line.

## `<c-contents>`: what the page holds

An empty `<c-contents></c-contents>` on the first screen lists the page's `h2` sections, linked, and shows each question's state (`Open`, `Answered`, `Settled`) as the user answers. The kit writes the list, so it stays right across versions. Use it on pages longer than about two screens, or with more than one question.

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
