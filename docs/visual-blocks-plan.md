# Visual blocks: one way to explain, in the reply and on pages

Agents have two ways to show things: `show_visual` (a small visual in the transcript, written in our own markup and drawn by the UI, `docs/visuals-research.md`) and `show_page` (an HTML page beside the chat, built on the kit, `docs/pages-research.md`). They overlap a lot, they were built in different styles, and the inline one doesn't do its job well: agents call `show_visual` first and write a short caption after it, so the visual is never part of the explanation, and it can only draw what the markup offers.

This plan brings the two together. An explanation is prose with visual blocks where they help, written in the reply itself. A page is a document beside the chat, built from the same components. Replies and pages share a parser, renderer, guide and answer controls. The reply sends through the turn's question set and the page sends through its chips. Two smaller features belong with it: Mermaid diagrams drawn in the app's own style (3.9), and saving a page as a standalone HTML file (3.10). Sections 1 and 2 give the reasons and the decisions, section 3 the design, section 4 the steps and their status.

Status: steps 0 (folded into 2), 1 (the Stop hook works), 2 (`visual_guide`), 3 (blocks in the reply), 4 (one renderer), 5 (inline questions and card chips), 6 (`Steps` and `Linked`), 7 (HTML blocks), 8 (shared components on pages) and 10 (exporting a page) are done. Steps 9 and 11 remain.

## 1. Where we are

| | `show_visual` | `show_page` |
|---|---|---|
| Where | In the reply, as its own block | In a panel beside the chat |
| Written as | Our markup (`Row`, `Card`, `Tree`, `Code`…), a tool call | Free HTML plus kit elements (`c-decision`, `c-code`, `c-steps`, `c-linked`) in a file |
| Drawn by | The UI (`Visual.tsx`), no model code runs | The page itself, in a sandbox (`srcdoc` in the panel, the pages origin in a tab) |
| Checks | Exact parse errors in the same turn, code excerpts compared with the file | Text checks (density, banned CSS, unknown components) and the layout check from the panel |
| Answers | None (clicking a card was "later") | Answers and notes as chips with the next message |
| Guide | About 1,900 tokens in the tool description, in every agent's context | Short rules in the description, the rest from `page_guide` on demand |

**The overlap.** Two names for the same idea (`<Code file line mark>` and `<c-code file lines mark>`, Tree and Timeline next to the kit's blocks), two check pipelines, two link schemes, two guides. The agent learns two dialects for one job.

**Why visuals come first.** Not the UI: `ui/src/blocks.ts` keeps prose and visual blocks in the order they arrive, so text, visual, text already renders. The prompts cause it. `prompts/orchestrator.md` says to show things with `show_visual` "instead of describing it in prose" and to keep the text around it short, and the tool's description and result say not to repeat its contents. Together that reads as: call the tool, then add a caption. And every visual in the middle of a reply costs a model call, so models avoid it.

**Questions sit apart from what they are about.** An `ask_user` set is one block after the visuals, where a page can put each question next to its option sketch. That is one of the reasons a page often feels better than a reply.

## 2. Decisions

| Question | Decision | Why |
|---|---|---|
| Merge inline visuals and pages into one? | **No, two places stay.** | They answer different needs: an inline visual is part of the explanation and moves on with the chat; a page is a document the user works on across turns (versions, answers, edits in place). Claude's inline visuals and its artifacts make the same split. |
| What is shared? | **Everything below the placement:** one set of components, one parser (`src/visual.ts`), one renderer, one set of checks and one guide. The destination follows the surface: pages send through page chips and replies through question sets. | Two dialects for one job cost the agent context and attention, and two implementations drift. |
| Inline: our markup or HTML? | **Our markup** (JSX-like tags with string attributes, never run). | The UI draws it as part of the transcript (search, selection, copy, focus, theme), and the shared renderer emits events for questions and chips. Errors are exact, it costs few tokens, and the app owns the design. Model HTML can't run in the UI's origin (it holds the API token), so every HTML block needs its own frame. |
| Tool call or part of the reply? | **Fenced blocks in the reply text** (` ```visual id=… `), like Mermaid. This reverses the "tool call" decision in `visuals-research.md` section 4. | The agent places a visual where it belongs in its story instead of before it, without a model call per visual. The blocks are also in the reply's text, so an orchestrator reading an expert's reply with `get_expert_output` sees them; tool calls it never saw. Fences, not free tags in prose: a stray `<` in a sentence would break free tags. |
| Errors without a tool result? | **Forgiving when drawing, strict when checking.** The manager checks the turn's blocks when the turn would end; a Stop hook sends the errors back, with one retry. A corrected block (same `id`) replaces the broken one in place. | The agent still fixes its mistakes in the same turn, and its text is never cut: the hook only runs once the reply is finished. |
| Questions | **Inline `Ask` / `Choice` is preferred in chats; `ask_user` stays** as the quick way to ask. **Experts use `ask_user` only.** | Questions next to the visual they are about, without losing the easy path. Experts' questions go to the user directly and are triaged by their chat; one structured tool keeps that simple. |
| Free-form drawing | **HTML blocks** (` ```html id=… `) in a sandboxed frame, as an escape hatch. SVG drawing goes through them; there is no separate `Sketch` element. | Pages already have the sandbox, the kit, the theme tokens and the layout report, so this is a small step. The risk is the agent reaching for HTML first; guard rails in 3.6. |
| Guidance | **A guide tool, `visual_guide`,** with about 200 tokens always in context. `page_guide` becomes part of it. | An agent that only writes text doesn't carry 1,900 tokens of markup rules, and the guide can be richer than a tool description (patterns for replies too). `page_guide` already proves the approach. |
| Mermaid's look | **Soft cards through CSS overrides.** | Rounded surfaces, clearer labels and quieter lines bring Mermaid into the transcript's visual style. |
| Mermaid on pages | **Yes, drawn by the app:** the page holds the source, the bridge asks the app to draw it, and the SVG goes back into the page; exports carry the drawn SVG. | Hand-drawn SVG for sequences, states and data models is a lot of output and agents place boxes badly. Drawing in the app keeps Mermaid (about 2 MB) out of pages and their copies, and gives pages the same look as replies. |
| Keeping a page | **Export as a standalone HTML file**, from the Page panel and with an agent tool, built on `bakePage`. | `bakePage` exists but nothing offers it: a page worked out with the user can't be committed or shared without Centurion. |
| Visual blocks in `.md` files (findings, the Files panel) | **Out of scope for now.** | Files are read by other programs; the current rule keeps markup out of them. |

## 3. Design

### 3.1 Blocks in the reply

```visual id=flow
<Row arrows>
  <Card title="Server" />
  <Card title="Auth" arrow="checks the token" />
</Row>
```

- The `Markdown` component draws ` ```visual ` and ` ```html ` blocks in the transcript only; in the Files panel they stay code blocks (out of scope above).
- `id` is a short name, unique within the turn. Without one, a block gets its position among the turn's blocks as id ("2"); the hook's error names it, so the fix can still replace it (`id=2`).
- `show_visual` is removed from the `display` server. Its calls in old transcripts are still drawn (`blocks.ts` keeps the `visual` block for them).

### 3.2 Checking and fixing

1. The agent writes its reply as usual: text, a visual, more text, a question. Messages arrive whole, so nothing is checked mid-sentence.
2. **Drawing is forgiving.** The UI uses the same parser in a lenient mode: unknown attributes are dropped, a tag left open closes at the end of its parent, long titles are cut with an ellipsis, an unknown element draws as a plain card with its text. The errors seen in testing (unknown attributes, long titles) become small flaws instead of a failed block.
3. **Checking is strict.** When the agent ends its turn, a Stop hook (`AgentRuntime`, with the agent's folders for `file:` links and `Code` excerpts) parses every block of the turn with the strict rules, plus pagecheck's text checks for HTML blocks. Fine: the turn ends, which is the normal case.
4. **Errors go back once.** The hook blocks the stop with the errors and their line numbers, and says: reply with only the corrected blocks, same ids, no other text. The agent keeps its whole context (cached), so it is one short call. A second failure is not sent back (the hook input says when it is already a retry), so it can't loop.
5. **The UI puts the fix in place.** A later block with the same id replaces the earlier one where it stands, like page versions; both stay in Claude's session file, the UI only draws the latest. A correction message shows nothing: its blocks go in place, and any stray text in it is dropped. While the turn runs, a block the UI parser finds broken shows "Drawing…" instead of a half-drawn version. If the fix fails too, the block draws as far as it can, with "Couldn't draw part of this" and a source toggle (as Mermaid does now).
6. **The turn's reply is the story, not the correction.** `finishTurn` takes `result.result`, the last assistant text, which after a correction is only the fixed blocks. The manager records the reply as the main message with the corrected blocks put in, so `get_expert_output`, notifications and the last replies in the state file get the whole explanation.
7. If the guide wasn't loaded in this conversation and a block fails, the error message also says to call `visual_guide`. A correct block written from memory is fine.

**Checked with the SDK (step 1)**, Agent SDK 0.3.318, Haiku, a streaming-input `query()` like `AgentRuntime`'s, with a `Stop` hook callback in `options.hooks`:
- Returning `{ decision: 'block', reason }` keeps the turn going: the agent gets the reason, answers, and the turn ends with **one** `result` (`num_turns: 2`). The queue's one-message-per-turn rule holds.
- `stop_hook_active` is `true` on the call after a block and `false` again in the next turn, so "one retry" is a check of that flag.
- The input's `last_assistant_message` is the text of the **last** assistant message only. A reply with tool calls between its paragraphs has several, so the check uses the turn's assistant texts that `AgentRuntime` already sees in the stream.
- `result.result` is the correction alone (point 6 is needed).
- Haiku followed "only the corrected block, no other text" exactly.
- **Live stream:** the reason arrives as a user message `Stop hook feedback:\n<reason>`, and Claude Code emits a `system` / `notification` message (`key: "stop-hook-error"`, "Stop hook error occurred · ctrl+o to see"). The UI hides both; the first must not render as a prompt from the user.
- **History:** `getSessionMessages` has no feedback message: the broken reply and the correction are two assistant messages in a row. Replacement by id works on that, and fork and rewind cut points (prompt uuids) are not affected.

### 3.3 One set of components

| Kind | Components |
|---|---|
| Existing | Row, Column, Card, Tree / Item, Timeline, More, Code, Bars, Image |
| New | **Ask / Choice** (a question with options, placed under what it is about), **Steps / Step** (step through a sequence, Back and Next in the block), **Linked** (parts that light up together, mostly cards with `Code` lines; within one block) |
| Merged from the kit | `c-code` becomes `Code`, `c-decision` becomes `Ask`, `c-steps` becomes `Steps`, `c-linked` becomes `Linked` |

```visual id=steps
<Steps>
  <Step>Request arrives</Step>
  <Step>Token is checked</Step>
  <Row>
    <Card step="1" title="Server" />
    <Card step="2" title="Auth" />
  </Row>
</Steps>
```

```visual id=expiry
<Linked>
  <Card link="check" title="Expiry check" />
  <Code file="src/auth.ts" line="40" links="42=check">…</Code>
</Linked>
```

The limits, the icon list and the error messages stay in `src/visual.ts`; the new elements get theirs there too.

### 3.4 One renderer

- Framework-free DOM code with one small stylesheet on the theme tokens, next to the parser (both without Node dependencies).
- `Visual.tsx` mounts it in the transcript; `kit.js` bundles it and draws `<c-visual>` elements on pages, whose content is the same markup.
- Links (`expert:`, `file:path:line`, URLs), chips and answers leave the renderer as events. The transcript handles them directly (the link events in `fileStore.ts`, the chips in `pageStore.ts`); on a page, `bridge.js` forwards them.
- Built before the new components, so none is built twice. `Visual.tsx`'s current drawing code goes.

### 3.5 Answers

- The `Ask` blocks of a reply become that turn's question set, created by the manager when it checks the blocks (3.2). Its status, the Needs you count and **Send answers** work as they do for `ask_user` sets; Start and Send still deliver only the structured choice (decisions never mix with chat).
- `ask_user` stays. The guide says to prefer inline `Ask` when the question belongs to a visual or a paragraph.
- **Chat replies only.** An expert uses `ask_user` in a reply. Experts can use `Ask` on pages, where answers go through the page.
- Clicking a card or item adds a chip to the composer ("about: Option B") instead of sending at once. This answers question 1 of `visuals-research.md` section 7.

### 3.6 HTML blocks

- A ` ```html id=… ` reply figure uses the panel's `srcdoc` approach. The frame has an opaque origin under `sandbox="allow-scripts"`, with inlined `page.css`, fonts, kit and theme tokens. Its CSP permits inline scripts and styles and data images while blocking fetches and remote resources. The host's frame policy blocks navigation to network URLs. The frame receives only the theme.
- The frame mounts when it scrolls into view and takes its height from the bridge, so a long history doesn't load dozens of frames.
- The Stop hook uses the shared page text checks for banned CSS, unknown components and other design issues. The source limit is 64 KiB. HTML blocks share IDs and correction behavior with visual blocks.
- The guide: HTML only for what the components can't draw (an interactive explorer, a custom drawing); everything else uses components. The "Never" list of pages applies.
- Two tiny prompts with Claude Haiku 5.5 tested cases that components could cover. “Visualize latencies of 12 ms and 30 ms” called `visual_guide` and used `Bars`. “Sketch how a browser, an API, and a cache connect” drew a Mermaid sequence without calling the guide. HTML was chosen in 0 of 2 replies.
- Chrome on an isolated manager showed the scripted SVG and kit card in light, dark and narrow layouts. The frame grew and shrank with its content. At most 4 of 58 frames mounted on the initial view, and an earlier frame mounted when scrolled into view. The browser blocked parent DOM and storage reads, fetch and remote resource loads, and both top-level and frame navigation attempts.

### 3.7 Guidance

Much of the page guide applies to replies too:

| Part | Inline components | HTML blocks | Pages |
|---|---|---|---|
| Writing (reading order, writing, making disagreement easy), the budget, the "Never" list | yes | yes | yes |
| "Explain each topic the way that suits it", headings as claims, a recommendation with what speaks against it | yes (claims become lead-in sentences) | yes | yes |
| Patterns: decision, plan, explanation, review, report | yes, written with components | yes | yes |
| Component reference | yes | yes | yes |
| Typography, layout, colour, raw diagrams and charts | no, the app draws components | yes | yes |
| One page per topic, editing in place, the file location, skeletons, contents | no | no | yes |

Three layers:

1. **Always in context, about 200 tokens**, in place of the visuals part of `prompts/orchestrator.md` and `prompts/expert.md` and of the long `show_visual` description: when a visual beats text, that ` ```visual ` and ` ```html ` blocks and pages exist, a visual is a figure in the explanation (a lead-in, the visual, what it means; several small ones beat one big one up front), and "before your first visual in this conversation, call `visual_guide`". This layer has to sell visuals, or agents forget them; it is what step 0 and later testing tune.
2. **`visual_guide({ task, pattern?, target?, html? })`** in the `display` server. It always returns the shared writing rules and the component reference; `pattern` adds that pattern (a short answer with one visual skips it); `html: true` adds the design part (typography, layout, colour, raw SVG); `target: "page"` adds the page-only part and the skeleton. The shared parts come once per conversation, with `full: true` to get them again, as `page_guide` does now. `page_guide` is removed; `show_page`'s description points to `visual_guide` with `target: "page"`.
3. **The checks back it up** (3.2, point 7).

Files: `guide/pages/` becomes `guide/writing.md`, `guide/components.md` (generated from the element list in `src/visual.ts`, so it can't drift, like `describeRoutes()`), `guide/patterns/*.md` (the five patterns, written for both targets), `guide/html.md` and `guide/page.md`. Per-chat replacements in `.centurion/prompts/` keep working per file.

### 3.8 Pages

- Pages stay HTML for layout, prose and free drawing; their components come from the shared set through `<c-visual>`.
- `pagecheck` parses each visual strictly and reports its file, link, image and excerpt issues at the HTML source line.
- Authors use `Code`, `Ask`, `Steps` and `Linked`. The kit still upgrades the old tags in saved pages and pagecheck warns about them. The plain blocks and `c-contents` stay page-only.
- Page `Ask` answers use the kit's answer store and page chips. `settled` shows a summary in place and `c-contents` follows each question's state.
- The standalone copy (3.10) inlines the renderer. `Steps`, `Linked` and editable `Ask` work offline. `Code` gets the baked highlighted excerpt and `Image` gets an embedded image.

### 3.9 Mermaid in the app's style

Today `ui/src/Mermaid.tsx` renders with `theme: 'base'` and fills `themeVariables` from `styles.css` (colours, the font, series hues for pies and xycharts). That gets the colours right but keeps Mermaid's shapes, weights and spacing, which don't fit `ui-design.md`.

- **Soft cards is the chosen style** across diagram types. Use Mermaid's `themeCSS` hook to style its generated SVG. Keep Mermaid's current source syntax, layout and rendering. Design in dark mode first and check light mode too.
- Use rounded nodes on `--raised`, hairline borders, quiet connectors, legible edge labels and soft group panels. Give sequence participants clearer labels and make lifelines recede. Use the transcript type scale and preserve the shapes, line patterns and marks that carry meaning in each diagram type.
- **Design reference.** `docs/mockups/mermaid-styles.html` shows CSS variants on Mermaid renders. The hand-placed State and Sequence studies illustrate typography and visual emphasis. Use those details where the generated SVG supports them. Add the Mermaid style to `ui-design.md` when it ships.
- The CSS keys on Mermaid's internal class names, which can change between versions; the mockup doubles as a check after a Mermaid upgrade.
- Mermaid on pages is step 11 (3.11), drawn by the app rather than inlined into the page. Mermaid inside HTML blocks is not planned.

### 3.10 Exporting a page

`bakePage` in `src/bake.ts` makes the standalone copy (the kit's CSS with its fonts and `kit.js` inlined, visual assets baked and the bridge omitted). Built (step 10):

- **In the Page panel:** a **Save as HTML** button next to *Open in a browser tab*. It downloads the version shown (current or an earlier one from the version menu) through `GET /api/agents/:id/page/export?path=…&version=…` (`Content-Disposition: attachment`, the page's file name). The route goes in the route table with its docs.
- **For agents:** `export_page({ path, to, overwrite? })` in the `display` server writes the standalone copy to `to`, which must be an `.html` path inside one of the agent's roots (`resolveInside`) and outside `.centurion/pages/`. It refuses an existing file unless `overwrite`, and returns the size and the bake's warnings (excerpts it could not read). This is how an agent commits a plan page for others, for example to `docs/`.
- **Answers:** the page is exported as it is. The copy carries the answers given so far as current choices, still changeable (not turned into settled lines), and the kit's *Copy answers* bar stays for readers who answer in the copy. Notes, chips and versions are Centurion-only and are left out.
- **Where the answers come from:** the panel's frame is sandboxed without storage, so only the browser holds a page's answers. The panel reports them to the manager (`POST .../page/answers`: after each change, when it opens a page that has some, and just before **Save as HTML**), which keeps them in memory per file. Both exports read them there, so `export_page` knows none after a restart until a panel has shown the page again, and its result says so. They are not stored in the state file and never reach the agent as a message.
- **How the copy carries them:** the bake writes them as data (`<script type="application/json" data-c-answers>`, before `kit.js`), and the kit starts from it. What a reader's browser kept wins on reload only if it was kept from the same answers, so a newer export saved over an old one shows its own. An earlier version is exported without answers.
- Step 8 added shared visuals to the export and kept the existing page answer format (3.8).

### 3.11 Mermaid on pages

Pages have no Mermaid today, so agents draw sequences, state machines and larger flows by hand in SVG. Inlining Mermaid into every page (and every standalone copy) costs about 2 MB, and the panel can't load it as a linked file (the frame is sandboxed with an opaque origin, `docs/pages-research.md` 5.4). So the app draws, and the page only holds the source.

- **In the page:** `<pre class="mermaid">` with the diagram's source (the same syntax as a ` ```mermaid ` block in a reply). `kit.js` finds them, shows a quiet placeholder of the right width, and asks the host through the bridge to draw each one.
- **In the panel:** `PagePanel` hands the source to the app's Mermaid module (`ui/src/Mermaid.tsx`, lazy loaded, `securityLevel: 'strict'`, with the theme and the styling of step 9) and posts the SVG back; the kit puts it in place and redraws when the theme changes. A diagram that fails to parse shows its source as a code block with the error, as in replies. `show_page`'s layout check waits until the page's diagrams are drawn, so it measures the real page.
- **Opened in a browser tab** (the pages origin, no app to draw): the page shows the SVG the panel drew last for that source, kept by the manager in memory like the answers in 3.10, else the source as a code block.
- **Export:** the copy carries the drawn SVGs as static markup, in a light and a dark version that switch with the reader's colour scheme, so it needs no Mermaid either. The panel reports the SVGs with the answers before **Save as HTML**. `export_page` uses the SVGs the manager knows; diagrams it doesn't know stay as source, and its result says so (open the page once to draw them).
- **The guide** (`visual_guide` with `target: "page"`): Mermaid where layout is the hard part (sequences, states, data models, flows with more than about 8 nodes or loops). Hand-drawn SVG or components stay for small comparison sketches, such as the decision pattern's same nodes in the same place for each option. `pagecheck` reports a `<pre class="mermaid">` it can't parse the first line of (an unknown diagram type).
- **Depends on step 9**, so it reuses the styled Mermaid; independent of the other steps. It touches `kit.js`, `bridge.js`, `PagePanel.tsx`, `pageStore.ts`, the bake and the page guide.

## 4. Steps

Each step ships on its own with its own commit. The docs it touches (`visuals-research.md`, `pages-research.md`, `ui-design.md`, `guide/`, `CLAUDE.md`, the README) are updated in the same commit.

| # | Step | Status |
|---|---|---|
| 0 | **Prompt fix:** rewrite the visual parts of `prompts/orchestrator.md`, `prompts/expert.md` and the `show_visual` description and result so visuals are figures in the explanation; measure how much of the ordering it fixes | folded into 2 |
| 1 | **Try the SDK Stop hook:** check that a hook callback can block the stop and pass a reason back, and what its input says on a retry. If it can't, the fallback is a `check_visual` tool the agent is told to call before finishing (weaker: it can skip it) | done: it works, findings at the end of 3.2 |
| 2 | **Guidance as a tool:** `visual_guide`, the always-on part, `guide/` split as in 3.7, the component reference generated from `src/visual.ts`, `page_guide` folded in | done: `src/guide.ts`, `prompts/visuals.md` for every agent, `VISUAL_ELEMENTS` as the one element list. Step 8 switched pages to the same component reference. Measured with Haiku on prompts that invite a visual: with the first wording neither got one (a table and lists instead), so the always-on part now says outright that a list or table of things that compare or connect is usually a visual; with it, the visual (a Mermaid flowchart) sat between the lead-in and the steps it explains, not first. Haiku skipped `visual_guide` when it reached for Mermaid |
| 3 | **Fenced blocks in the reply** with the current React renderer: lenient and strict parsing, the Stop hook check, replacement by id, "Drawing…", the recorded reply (3.2), `show_visual` removed | done: `src/visualblocks.ts` (blocks, ids, `resolveTurn`), `parseVisual(…, { lenient })`, `checkReplyVisuals` in `src/display.ts`, the hook in `AgentRuntime`. A correction is known exactly on the manager's side (texts after the block); the UI recognises it as a text that follows the previous one without a tool call and holds only blocks that replace earlier ones. Parse warnings don't block; reference warnings (a `Code` excerpt that doesn't match its file) do. Run with Haiku: it called `visual_guide`, put two visuals between its paragraphs, the hook caught a planted `colour="red"`, the fix was the block alone and replaced it in place, and the recorded reply was the whole explanation with the fix in. A fix sent back unchanged (asked for in the test) ends the turn and draws as far as it can |
| 4 | **One renderer** (3.4), used by `Visual.tsx` and the kit's `<c-visual>` | done: `src/visualrender.ts` and `src/visual.css` (the visual rules moved out of `styles.css`, plus the transcript's prose rules written out for pages); `Visual.tsx` mounts it with a host for links (`fileLinks`, selecting experts), highlighting, the Files API (an excerpt is highlighted in context once its file is read) and images. Checked against the old React renderer by comparing every element's box and computed style in light and dark: equal. `kit/visual.js` (`npm run build:kit`) draws `<c-visual>`; the server and the bake wrap its markup in a `<script type="text/x-visual">` so the browser doesn't parse it, and bake each `Code`'s highlighted lines into the element. Links go through the bridge as `link`. `pagecheck` only skips the markup for now (strict checks in step 8) |
| 5 | **Answers:** inline `Ask` / `Choice` as the turn's question set, card chips | done. The Stop hook checks the final blocks and the Manager registers one question set on successful turn completion. The transcript draws choices where they were asked and sends them together through the existing answers endpoint. Experts use `ask_user`. Unlinked Cards and Items add removable composer chips. |
| 6 | **`Steps` and `Linked`** as shared components | done: in `VISUAL_ELEMENTS` (so the generated reference and the guide's examples have them) and the renderer. `step="n"` on any element inside a `Steps` (the arrow into it goes with it); `link="name"` on Cards and Items inside a `Linked` (a link a click follows still works there), `links="42=name"` on Code. Strict checks: a step past the captions, `step` / names / `links` outside their wrapper, a name only one part uses, a Steps in a Steps or a Linked in a Linked (each may hold the other), captions holding elements. Drawing clamps a step to the last one. Code lines are found by the pointer's position, so their text stays selectable. Run with Haiku: both passed the Stop hook, stepped with the mouse and the arrow keys and lit up on hover and Tab; on a page in the panel and in an exported copy too. The kit also retains the old tags for saved pages |
| 7 | **HTML blocks** (3.6) | done. Lazy, sandboxed transcript figures with theme, height and link events, shared Stop hook checks and replacement by ID, and an HTML guide. Haiku results in 3.6. |
| 8 | **Pages on the shared components** (3.8), the bake included | done. Shared validation and guide, page Ask answers and contents states, offline Code and Image, and compatibility for saved kit pages. |
| 9 | **Mermaid in the app's style** (3.9). Apply Soft cards through CSS overrides. Independent | design picked. Implementation todo (the user takes this one) |
| 10 | **Export a page** (3.10): the route, Save as HTML in the panel, `export_page`. Independent; can go any time | done: `GET .../page/export`, the panel's button (below 480 px its title bar takes two rows to fit it) and `export_page`; answers reported to the manager and written into the copy, still changeable |
| 11 | **Mermaid on pages** (3.11): drawn by the app through the bridge, kept for tabs and exports, the guide. After step 9 | todo |

## 5. Risks

- **The Stop hook** works in SDK 0.3.318 (3.2). Its live messages (the feedback prompt, the "Stop hook error" notification) are Claude Code details that may change between SDK versions; recognise them in one place.
- **Agents forget visuals** once the guide isn't in context. The always-on part has to be good; test with Haiku as for `show_visual`.
- **HTML first.** Agents may pick HTML because it is the most flexible. Guide, checks and measuring in 3.6.
- **Corrections in the transcript.** A visible flash of "Drawing…" and an extra call on errors. The lenient parser keeps errors rare.
- **The renderer rewrite** (step 4) touches the transcript and the kit at once; do it before the new components and keep the current look.
- **Old transcripts** keep their `show_visual` calls; the `visual` block path stays for them.
- **Mermaid upgrades** can rename the classes the CSS keys on (3.9).

## 6. Settled questions

1. Stray text in a correction message is dropped (3.2).
2. Inline `Ask` is for chats; experts use `ask_user` (3.5).
3. An exported page keeps its answers changeable (3.10).

## 7. Open questions

None at the moment.
