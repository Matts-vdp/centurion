# Porting the visual features to the work repo

The visual features Centurion gained from 2026-11-26 to 2026-11-28, with the commits and files to read for each. Read this together with this repository: the files have the details, this doc says where to look and what matters.

## Scope and starting point

- **Range:** `f5a0cfe..3a54d8d` (`git log --no-merges f5a0cfe..3a54d8d`). The work repo has everything up to `f5a0cfe` (1.1.1): the first inline visuals (`show_visual` with Row, Column, Card, Tree, Timeline, More, Code, Bars, Image), Mermaid code blocks, question sets (`ask_user`), plans, the Files panel and keep-warm. Its own changes since then may have moved or renamed some of these, so find the matching places there.
- **Port the end state, not the history.** Several pieces were built and replaced within the range: the `show_visual` tool, the `page_guide` tool, `guide/pages/`, the first kit tags (`c-decision`, `c-option`, `c-fact`, `c-sketch`, `c-steps`, `c-linked`, `c-code`), the page-only classes (`c-lede`, `c-facts`, `c-risks`, `c-assume`, `c-compare`, `c-state`) and the composer's separate **Send answers** button. Read the files at `3a54d8d` for what to build; read a commit's diff to see how a piece was wired in. Commits marked *(history)* below were later reworked.
- **Left out:** the guide evals (`scripts/guide-eval.mjs`, `docs/mockups/guide-evals/`) and all of `docs/mockups/`. Commits not listed below only touch docs (research rounds, plans, eval scores); their content is in the design docs.

## What agents get, in short

- **The `display` MCP server** (`createDisplayTools` in `src/display.ts`, every agent): `show_visual` is removed; `visual_guide`, `show_page` and `export_page` are new.
- **In replies:** ```` ```visual id=… ```` and ```` ```html id=… ```` blocks, and ```` ```mermaid ```` as before. Chats can put `Ask` in a reply; experts can't (`allowAsk` in `checkReplyVisuals`).
- **Pages** live in `.centurion/pages/<name>.html` of the agent's folder by default, versions in `.versions/` next to the page, saved reusable components in `.centurion/pages/kit/`.
- **Prompt:** `prompts/visuals.md` after every agent's own prompt.

## Design docs

| Doc | What to read |
|---|---|
| `docs/visual-blocks-plan.md` | The main design: decisions (section 2), each piece (section 3), steps with what was built (section 4) |
| `docs/pages-research.md` | Pages: **5.6 "As built"** first; 5.1–5.5 for the reasons; 6 for the guide's approach |
| `docs/page-guide-plan.md` | The guide rework: the ladder of forms (4.1), principles (4.3), components promoted and removed (4.5), recipes (4.6) |
| `docs/ui-design.md` | The look: sections on visuals, pages, Mermaid diagrams, questions and the composer |
| `CLAUDE.md` | The Layout section's entries for visuals, pages and decisions, and the design decision "Visual components use markup in the reply" |
| `docs/pages-ux-research.md` | Background only: the UX principles the guide condenses |

## Suggested order

1. Components and renderer (topic 2), then visuals in the reply (1), since the blocks need the strict parser.
2. Inline questions (3) and Mermaid styling (5), independent of each other.
3. The page kit and pages (6), with the checks (9). HTML blocks (4) reuse the kit and the page text checks, so they come after.
4. Mermaid on pages (7) and export (8).
5. The guide (10) grows along with each step; its final text comes last.

## Build and packaging

- `package.json`: `build:kit` (`scripts/kit-fonts.mjs`, `scripts/kit-highlight.mjs`, `scripts/kit-visual.mjs`) runs before the UI and server builds; `kit` is in `files`; new scripts `test:visual`, `test:pages`, `test:bake`, `test:guide`; `linkedom` is new (renderer tests).
- `.gitignore`: the generated `kit/fonts/`, `kit/highlight.js` and `kit/visual.js`.
- `src/paths.ts`: `guideDir` next to the prompts and the UI.
- `src/config.ts`: `pagesPort` (0 picks a free port).
- New routes go in the route table in `src/server.ts` with their summary and body docs, and config fields need a description; `npm run check:docs` fails otherwise. `src/docs.ts` lists `visuals.md` among the replaceable prompts.

---

## 1. Visuals inside the reply

Agents write ```` ```visual id=… ```` blocks in their text, where they belong in the explanation, instead of calling `show_visual`. The UI draws them leniently; a Stop hook checks them strictly when the turn ends and sends errors back once; the agent's fixed blocks replace the broken ones in place by id.

**Commits:** `694ee95` (the whole feature), `fec85d1` (SDK findings on the Stop hook, in the plan).

**Files:**
- `src/visualblocks.ts`: finding visual and HTML fences, ids (position when missing), `resolveTurn` (replacement by id, corrections dropped), `STOP_HOOK_FEEDBACK` / `STOP_HOOK_NOTIFICATION`.
- `src/agent.ts`: the Stop hook (`onStop`, registered in `options.hooks.Stop`), the turn's assistant texts, which texts are corrections, and the recorded reply with the fixes put in.
- `src/display.ts`: `checkReplyVisuals` (strict parse plus reference checks), `guideCalled`.
- `src/manager.ts`: wiring `checkVisuals` into the runtime; hiding Stop hook feedback from history.
- UI: `ui/src/blocks.ts`, `ui/src/timeline.ts`, `ui/src/Transcript.tsx`, `ui/src/Visual.tsx` (the `Markdown` fence handling, "Drawing…", correction texts).
- Tests: `scripts/test-visual.mjs`.

**What matters:**
- The SDK behaviour the design relies on is in `CLAUDE.md` → SDK gotchas ("A `Stop` hook callback…") and `docs/visual-blocks-plan.md` 3.2: `{ decision: 'block', reason }` keeps one `result`; `stop_hook_active` limits it to one retry; `last_assistant_message` and `result.result` hold only the last text, so the runtime collects the turn's texts itself and records the reply with the fixes in.
- The live stream carries a `Stop hook feedback:` user message and a `stop-hook-error` notification; both must be hidden. The session file has neither, so history replays as two assistant messages in a row.
- Parse warnings don't block the stop; reference errors (a `Code` excerpt that doesn't match its file) do.
- The hook is added in `AgentRuntime`, not in the manager's shared `buildOptions`, so keep-warm pings (forks built from `buildOptions`) don't run it.

## 2. One component set and one renderer

One parser and one framework-free DOM renderer, shared by the React transcript and by pages (`<c-visual>`), with the new components `Ask` / `Choice`, `Steps` / `Step`, `Linked`, `State` and `Assumes`.

**Commits:** `9e29a8a` (the renderer; the old React drawing code goes), `a4376c5` (Steps and Linked), `42841c6` (State and Assumes), `7638477` (reasons inside each Choice), `3a54d8d` (an element with `choice="key"` is the option itself). Ask's controls are in topic 3.

**Files:**
- `src/visual.ts`: the parser (strict and `lenient`), `VISUAL_ELEMENTS` (the one element list, which also generates the guide's reference), limits, icons, error messages.
- `src/visualrender.ts`: `renderVisual(markup, { block, live, host })`; the host interface (links, highlighting, file reads, images) and `onEvent` (links, card chips, answers).
- `src/visual.css` (all visual styles, moved out of `ui/src/styles.css`), `src/visualicons.ts` (generated by `scripts/visual-icons.mjs` from lucide-react).
- `ui/src/Visual.tsx` mounts it; `ui/src/main.tsx` imports `src/visual.css` after `styles.css`.
- For pages: `scripts/kit-visual.mjs` and `scripts/kit-visual-options.mjs` bundle it into `kit/visual.js`.
- Tests: `scripts/test-render.mjs`, `scripts/test-steps.mjs` (linkedom).

**What matters:** the parser and renderer have no Node or React dependencies, so the same code runs in the transcript, in a page and in an exported copy. When the renderer replaced the React one, every element's box and computed style was compared in light and dark; do the same check against the work repo's current visuals.

## 3. Inline questions and answers through the composer

An `Ask` in a chat reply becomes that turn's question set. Reply Asks, page Asks and `ask_user` blocks share one set of controls. Ready answers, page notes and `about:` card chips go with the next message through one summary chip in the composer footer.

**Commits:** `c5351f2` (inline questions and card chips), `472f70b` (the server accepts answers inside a composer message), `49de17b` *(history: separate chips)*, `82b5877` (the one footer summary chip, final), `54159c3` (aligned controls), `2b21cbf` (shared answer data and formatting), `3893ab3` (`ask_user` and pages on the shared Ask).

**Files:**
- Backend: `src/decisions.ts` (validation and the messages answers turn into), `src/answers.ts` (shared answer data and formatter), `src/types.ts` (`QuestionAnswer`, `promptUuid`, option `key`), `src/state.ts` (reads old `text` answers as Other), `src/manager.ts` (registers the set when the turn completes, keyed to the prompt UUID; answers in messages), `src/server.ts` (`POST .../messages` takes `answers` next to `text` and `images`), `src/tools.ts` (`ask_user`).
- UI: `ui/src/api.ts` (`send` with answers), `ui/src/questionDrafts.ts` (drafts per browser), `ui/src/Questions.tsx` (mounts tool questions with `renderAsk`; title, progress, routing, send), `ui/src/Composer.tsx` (the footer summary chip), `ui/src/Transcript.tsx`, `ui/src/blocks.ts`, `ui/src/status.ts`, `ui/src/pageStore.ts`.
- Renderer side: `renderAsk` and the folded answer lines in `src/visualrender.ts`.

**What matters:** experts don't get inline `Ask` in replies; they keep `ask_user` (their questions go to the user directly). A composer send sets every other open question set aside (status `chat`, still answerable). Plans still send only through Start.

## 4. Inline HTML figures in replies

```` ```html id=… ```` blocks for drawings and interactions the components can't do, in a sandboxed frame.

**Commits:** `8573c20`.

**Files:** `ui/src/HtmlBlock.tsx` (lazy `srcdoc` frames, height and link messages), `ui/src/htmlBlockDocument.ts` (the frame document: CSP, kit, theme), `ui/index.html` (`frame-src 'none'` so frames can't navigate to the network), `kit/bridge.js` (height, theme, links), `src/visualblocks.ts` and `src/agent.ts` (same ids and corrections as visual blocks), `src/pagecheck-text.ts` (the checks, 64 KiB limit), `guide/html.md`.

**What matters:** the frame has an opaque origin (`sandbox="allow-scripts"`) because the UI holds the API token; it receives only the theme. Frames mount when scrolled into view.

## 5. Mermaid in the app's style

**Commits:** `9680f06` (Soft cards), `029e3f3` (colour classes `ok`, `bad`, `warn`, `accent`, `hue0`–`hue5`).

**Files:** `ui/src/mermaidConfig.ts` (`buildMermaidConfig()`: theme variables and CSS overrides for both themes, `MERMAID_CLASSES`), `ui/src/Mermaid.tsx`, `ui/src/styles.css`, `docs/ui-design.md` ("Mermaid diagrams").

**What matters:** styling only through Mermaid's `themeVariables` and `themeCSS`, strict security level; the same config is reused for pages (topic 7).

## 6. Pages beside the chat

The agent writes an HTML file and calls `show_page`; a Page panel shows it beside the transcript, where the user reads, comments and answers over several turns.

**Commits:**
- Backend: `744efc1` (show_page, text checks, versions, pages origin), `1d40801` (panel loads `srcdoc`, layout check), `55a72c4` (file and expert links, unanswered questions), `fd92656` (contents, settled questions, layout check at 520 px), `569049d` (pages on the shared visuals).
- Kit: `6c80444`, `ba4f431`, `01737b9`, `2b6f6b7` *(history: the first kit)*; `f6f55bd` (the final kit: plain-HTML defaults, legacy components removed).
- UI: `d91adb7` (panel, chips, transcript line), `61b23fc` (lighter note card), `8ce129e` (Page chip in the header), `332408a` (lighter page bar).

**Files:**
- `src/display.ts`: `show_page` (path rules, size limit, checks, waiting for the layout report, its result).
- `src/pages.ts`: versions in `.versions/`, `data-c-line` marks, `servePage`, `PageHost` (the pages origin, a capability key per file, the layout wait); `src/manager.ts` holds `pages = new PageHost()`.
- `src/server.ts`: routes `GET /api/agents/:id/page`, `.../page/document`, `POST .../page/layout`, `.../page/answers`, the `page` SSE event.
- `src/confine.ts` (`resolveInside`) for paths.
- `kit/page.css`, `kit/kit.js` (`<c-visual>`, `<c-contents>`, the answer store, `CenturionKit`), `kit/bridge.js` (comment mode, notes, messages with the panel), `kit/fonts.json`, `scripts/kit-fonts.mjs`, `scripts/kit-highlight.mjs`.
- UI: `ui/src/PagePanel.tsx`, `ui/src/pageStore.ts` (state, notes, chips, the message block), `ui/src/store.ts` (the `page` SSE event, `onPage`), `ui/src/AgentView.tsx` (Page panel in place of Files), `ui/src/Header.tsx` (Page chip), `ui/src/Transcript.tsx` (the "Opened page" line), `ui/src/Files.tsx` / `ui/src/fileStore.ts` (links from pages), `ui/src/Composer.tsx`.
- Tests: `scripts/test-pages.mjs`.

**What matters:**
- **Isolation:** the panel fetches the document from the API and loads it as `srcdoc` in an opaque-origin frame (`sandbox="allow-scripts allow-forms"`, CSP as a meta tag, no network). The desktop app's browser blocks frames from another port, so the second origin (`pagesPort`) is only for "Open in a browser tab".
- **Layout check:** `show_page` emits the `page` event and waits up to 8 s (`LAYOUT_WAIT_MS`, not at all without a connected UI) for the panel to measure overflow, clipped text and overlaps, also in a hidden 520 px frame.
- **Versions need no state:** every shown version is copied to `.versions/<name>.v<n>.html` when it differs from the last.
- Notes carry section, a short label or quote, a selector and the source line, never an element's full text.

## 7. Mermaid on pages

**Commits:** `63085ab`.

**Files:** `kit/kit.js` and `kit/bridge.js` (find `<pre class="mermaid">`, placeholder, ask the host to draw), `ui/src/PagePanel.tsx` / `ui/src/pageStore.ts` (draw with the shared renderer, post the SVG back, redraw on theme change), `src/pagemermaid.ts` (light and dark SVGs kept in memory per page and source), `src/server.ts` (`POST .../page/diagrams`), `src/bake.ts`, `src/pagecheck.ts` (unknown diagram types).

**What matters:** Mermaid (about 2 MB) never goes into a page or a copy; tabs and exports use the cached SVGs and fall back to the source as code.

## 8. Export as standalone HTML

**Commits:** `45c386e` (the bake), `2b6f6b7` (highlighting in copies), `dc8f5b2` (Save as HTML and `export_page`).

**Files:** `src/bake.ts` (`bakePage`; `hosted` adds the highlighter and bridge for serving), `src/display.ts` (`export_page`, `exportTarget`), `src/server.ts` (`GET .../page/export`, `POST .../page/answers`), `ui/src/PagePanel.tsx` (the button; reports answers and diagrams first), `ui/src/api.ts` (`apiFile`, a download with the token in a header), `ui/src/icons.tsx` (the download icon). Tests: `scripts/test-bake.mjs`.

**What matters:** the panel's frame has no storage, so the browser reports answers to the manager (memory only) and the bake writes them into the copy as `<script type="application/json" data-c-answers>`, still changeable. `export_page` writes only `.html` inside the agent's folders, outside `.centurion/pages/`, and refuses an existing file without `overwrite`.

## 9. Checks for pages and HTML blocks

**Commits:** `744efc1`, `55a72c4`, `fd92656`, `569049d` (strict visual checks on pages), `96c8a87`, `a87dcb0`, `029e3f3`, `3a54d8d`.

**Files:** `src/pagecheck-text.ts` (budgets, unknown `c-` tags, banned CSS, written-out colours, `<details open>`, preselected inputs, emoji, network and linked files, prose in `dl`), `src/pagecheck.ts` (strict parse of each `<c-visual>`, mapped to HTML source lines; Mermaid), `src/pagevisual.ts` (finding page visuals outside comments and attributes), `src/visualcheck.ts` (links, files, images, `Code` excerpts; shared with replies).

**What matters:** the warnings that name a removed kit piece and its replacement exist only because this repo had saved pages with them. The work repo never had those pieces, so it can skip them.

## 10. Guidance for agents

A short always-on prompt for every agent, and `visual_guide` for the rest, on demand.

**Commits:** `856dd30` (`visual_guide` replaces `page_guide`, `guide/` split, the always-on prompt), `c5351f2` (Ask in the guide, `guide/agent.md`), `617aca8` (the reworked guide: ladder of forms, claims first, questions with their content, patterns without skeletons), `c35f4bc` and `3f18b28` (recipes), `5685a04`, `7638477`, `3a54d8d`. *(History: `e64382d`, `2e16e5d`, `b1b867b` and the guide parts of `fd92656` wrote `guide/pages/`, since removed.)*

**Files:**
- `prompts/visuals.md`: the always-on part, appended to every agent's prompt in `src/manager.ts` (next to the expert and chat prompts, replaceable per chat). The visuals paragraph of `prompts/orchestrator.md` was removed.
- `src/guide.ts`: puts the guide together (`writing.md`, `components.md` with the element list from `src/visual.ts`, the pattern, `html.md` and its recipe list, `page.md`), per-chat replacements in `.centurion/prompts/guide/`.
- `src/display.ts`: the `visual_guide` tool (`task`, `pattern`, `target`, `html`, `recipe`); `src/manager.ts`: `guideSent` (shared parts once per session, reset on compaction).
- `guide/writing.md`, `guide/components.md`, `guide/html.md`, `guide/page.md`, `guide/patterns/*.md`, `guide/recipes/*.md`, `guide/agent.md`; `src/docs.ts` (help output).
- `scripts/guide-size.mjs` (what `visual_guide` sends), tests in `scripts/test-guide.mjs`.

**What matters:** the always-on part has to sell visuals or agents forget them; `docs/visual-blocks-plan.md` step 2 records what testing changed in its wording. The page guide's target was to stay at or under about 4,000 words (`docs/page-guide-plan.md` section 2); `scripts/guide-size.mjs` prints the word count per pattern. The guide text names Centurion's own paths and components, so check it against the work repo's names.
