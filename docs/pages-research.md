# Pages: HTML documents the agent opens beside the chat

The ask: an agent writes an HTML file that explains something or asks for decisions, calls a tool with its path, and the UI shows it in a panel next to the transcript. The UI adds a script to the page so the user can use it as a page (click, choose, fill in) or switch to a comment mode to select elements and leave feedback. Both kinds of input collect into the next message. The hard part is not the plumbing, it is getting the agent to write pages that are easy and pleasant to read: no walls of text, and not the default agent look of bordered cards with a coloured left edge.

This note covers what existing skills do (section 1), why agent pages look the way they do and what actually helps (sections 2 and 3), the interaction patterns worth borrowing (section 4), and a proposal for Centurion (sections 5 to 7). The kit (5.4), the guide (section 6; since visual blocks step 2 it is part of `visual_guide`, in `guide/`), the tools, the panel and the composer chips are built (5.6 lists what the build changed). The research on reading, understanding, deciding and sparring behind the guide is in `docs/pages-ux-research.md`.

## 1. What exists

| Project | What it is | How the page reaches the user | How it gets the look |
|---|---|---|---|
| **lavish** ([kunchenguid/lavish-axi](https://github.com/kunchenguid/lavish-axi)) | A Claude Code skill plus a CLI. The agent writes an HTML file, `npx lavish-axi <file>` opens it in a local review server, `lavish-axi poll <file>` long-polls for the user's feedback. | Sandboxed iframe in a browser UI with a chat-like composer. An injected SDK adds annotation, DOM snapshots, feedback controls and a layout checker. The file itself stays clean. | **Injects no design system.** Order: the look the user named, else the project's own design system (its tokens, theme, component library), else a fallback of Tailwind + DaisyUI with the `luxury` theme. Per-kind "playbooks" (`lavish-axi playbook diagram|table|comparison|plan|code|explanation|input|slides`) the agent must read before writing. |
| **visual-explainer** ([nicobailon](https://github.com/nicobailon/visual-explainer)) | A skill that turns plans, diffs and architecture into self-contained HTML pages opened in the browser. | A file in `~/.agent/diagrams/`, opened in the browser. Read-only. | Long reference files: font pairings to rotate, palettes, banned violet accents, CSS patterns, Mermaid shell with zoom, density caps for slides, a pre-delivery checklist. |
| **Plannotator** ([backnotprop/plannotator](https://github.com/backnotprop/plannotator)) | A review UI for plans, diffs and HTML pages, hooked into `ExitPlanMode`. | Local server, browser UI. Inline annotations (comment, redline, markup, label), an approve/deny gate for plans, feedback returned as the agent's next turn. Its explainer skill reuses visual-explainer with its own tokens. | "Whitespace is a feature", "one idea per viewport", "show, don't describe", a fixed section order for plans (header, 3 to 5 stats, timeline, diagram, risks, open questions). |
| **Thariq Shihipar, "The Unreasonable Effectiveness of HTML"** ([Claude blog](https://claude.com/blog/using-claude-code-the-unreasonable-effectiveness-of-html), [gallery](https://thariqs.github.io/html-effectiveness/)) | The essay that started the trend, from the Claude Code team, with 20 example pages (approaches side by side, implementation plan, PR review with margin notes, module map, incident timeline, triage board, prompt tuner). | Files opened in the browser. Interaction goes back through **copy as prompt** buttons. | Mostly the prompt: name the shape ("a grid so I can compare them", "optimize it for someone reading it once"), ask for specific elements (TL;DR, diagram, annotated snippets, gotchas). |
| **frontend-design** ([Anthropic skill](https://github.com/anthropics/skills/tree/main/skills/frontend-design), [blog](https://claude.com/blog/improving-frontend-design-through-skills), [cookbook](https://platform.claude.com/cookbook/coding-prompting-for-frontend-aesthetics)) | Anthropic's guidance against generic AI design, for products and landing pages. | Not about delivery. | Named anti-patterns, a token plan before code, "one bold element, everything else quiet", structure that encodes real information. |
| **good-html** ([duyet/skills](https://www.skills.sh/duyet/skills/good-html)), **html-artifacts** ([dogum](https://dogum.github.io/html-artifacts/)) | Smaller skills on Thariq's thesis. | Files. | Single file, no frameworks, muted palette; avoid gradient heroes, indigo, emoji headers, glassmorphism; prefer plain typographic CSS over card-heavy styling. html-artifacts also says when Markdown is still better (chat replies, three-bullet summaries, specs reviewed in git). |

**What they share:** the agent writes a self-contained HTML file; delivery and review are a separate program; the design quality depends almost entirely on instructions the agent reads before writing. None of them measures how much text a page has. lavish's layout checker catches overflow and clipped text, not walls of text.

**A warning from reading their guides:** visual-explainer's own templates prescribe the look you want to avoid. Cards get "an optional 3 px coloured left accent border", callouts are "left border plus tinted background", labels and badges are "monospace, uppercase, 9 to 11 px with letter-spacing", and the plan skeleton opens with stat tiles. Plannotator's PR page has a "TL;DR card with accent left border". Copying those guides would import the problem. Anthropic's frontend-design and the artifact guidance both list exactly these as tells: "accent bar/rail on rounded cards", "ALL-CAPS eyebrows", "identical rounded cards with one radius and grey shadow", "big number, small label" openers.

## 2. Why agent pages look like this

- **Distributional convergence** ([Anthropic](https://claude.com/blog/improving-frontend-design-through-skills)): without direction the model samples the most common design on the web, so every page converges on the same safe template. The capability is there; the defaults hide it.
- **Text is the model's native output.** Asked to explain, it writes paragraphs and then wraps them in boxes. A box around a paragraph is still a paragraph. The left-bordered card is what "make this look structured" turns into when the content itself has not been restructured.
- **Banning one thing moves it next door.** Anthropic found that banning Inter made models converge on Space Grotesk instead. Lists of banned patterns help, but a ban without a replacement just picks the next default.
- **No feedback loop.** The agent never sees its page. lavish and visual-explainer add checks (layout warnings, a checklist), but those only catch broken layout, not tedious pages.

## 3. What helps

### 3.1 Readers scan, so write less and structure the rest

The usability research on web reading is old and consistent ([NN/g, 1997](https://www.nngroup.com/articles/how-users-read-on-the-web/), [plainlanguage.gov](https://www.plainlanguage.gov/guidelines/web)):
- 79 % of test users scanned a new page; only 16 % read word by word. Later logs put the share of words read at about 18 to 28 %, falling as the page gets longer.
- The same content rewritten **concise** (half the words) scored 58 % better; **scannable** (headings, lists, highlighted keywords) 47 % better; both plus objective language 124 % better.
- Readers follow an **F-pattern**: the first lines of the page, the first words of each block, the left edge ([NN/g](https://www.nngroup.com/articles/f-shaped-pattern-reading-web-content/)). So the answer goes first (inverted pyramid), and each block's first words must carry it.

For agent pages this means numbers the agent can check, not adjectives (section 6.3 has the budget). Thariq's own reason for HTML fits: he stopped reading long plans, and a page that is quick to scan brought his attention back.

### 3.2 Constrain the look instead of asking for taste

Three ways to get a consistent, good look, from least to most reliable:

1. **Taste instructions** (frontend-design, visual-explainer): font pairings, palettes, banned lists. They improve the average but vary per page, cost a long guide, and each agent re-derives a design.
2. **A component library the agent composes** (lavish's DaisyUI fallback). More consistent, but DaisyUI's cards, stats and alerts are exactly the dashboard look, and Tailwind pages are long.
3. **The host's own design system, shipped to the page** (lavish's first choice when the project has one, and how `show_visual` already works: "the look comes from the host, not from the agent"). The agent writes semantic HTML with a small set of classes; the host's stylesheet makes it look right in both themes. The agent's design decisions shrink to *which pattern fits this content*, which is the decision it is good at.

Centurion has a design system (`docs/ui-design.md`) and the page shows inside it, so option 3 fits. It also answers the frontend-design objection: that guidance is for products that need a brand. A page in an instrument should look like part of the instrument, and the user's complaint is walls of text and bordered cards, not too little novelty.

### 3.3 Give the agent patterns, not freedom

lavish's playbooks are the strongest idea in its design: before writing, the agent reads the playbook for the kind of page (comparison, plan, explanation, input). Each one says what the page leads with and what to avoid ("name the decision at the top", "make costs as visible as benefits", "don't equalise options if one is clearly better", "separate verified claims from inference", "end with what was left out"). That is content guidance, and it is what makes the pages useful rather than decorated.

### 3.4 Check the page and tell the agent

`show_visual` already returns parse errors and stale-code warnings so the agent fixes them in the same turn. A page tool can do the same with a **density check**: words per section, paragraph length, sections with no structure, banned CSS (`border-left` on boxes, `text-transform: uppercase`, gradients), inline colours instead of tokens, missing kit. It returns warnings, not errors, so the agent revises once. No other tool does this, and it is the only lever that measures the problem directly.

## 4. Interaction patterns worth borrowing

- **Two modes** (lavish): *Use* and *Comment*, toggled with `Ctrl+I`. A page can set its starting mode (`data-lavish-annotate="off"` for decision pages, so clicks on choices don't open comment cards). Native controls (inputs, buttons, `summary`) always stay usable.
- **Comment on an element or on selected text** (lavish, Plannotator). The note keeps the element's text, a CSS selector, and for table cells the row and column names, so the agent knows what was meant without guessing.
- **Queue, then send** (lavish): notes collect in the tab and go out together. Delivery receipts under each sent note: seen, working, done.
- **One prompt per decision, not per click** (lavish's `input` playbook): radio buttons and checkboxes only change local state; a per-question "Use this" or one Send turns the selection into a prompt. Selected and queued look different.
- **Tracked batch** (lavish): for triage pages, each item has a visible ID, the user marks them, and the agent must answer for every ID (done, deferred with a reason, or rejected with a reason).
- **Approve / deny gate** (Plannotator) for plans.
- **Copy as prompt** (Thariq) for pages opened outside the tool.
- **Live reload that keeps state** (lavish): scroll position, open notes and answers survive when the agent edits the file. A revisions legend can mark what changed since the last version.

## 5. Proposal for Centurion

### 5.1 The tool

`show_page({ path, title? })` in the `display` MCP server, next to `show_visual`, for every agent.
- `path` must resolve inside one of the agent's roots (`resolveInside`), be `.html`, and stay under a size limit.
- **Checks** (decided in round four): the text checks (density, unknown components, banned CSS) plus a **layout check in the panel**: `show_page` waits a moment for the user's panel to draw the page and returns overflow, clipped text and overlaps from that real render. No automatic screenshots, since images fill the context fast; a way to give the agent a picture on request is discussed in round five.
- The tool runs the density check (3.4) and returns its warnings, or "Opened beside the chat" plus a line telling the agent not to repeat the page in its reply (the same trick that stopped `show_visual` from being explained twice).
- **The guide** (decided in round three, option B): the `show_page` description holds only the short rules (when to make a page, the budget, what not to do). The patterns come from a second tool, `page_guide({ pattern, task })`, which the agent calls before writing. `task` says in a line what the page is for ("compare two caching options for the auth repo"), so the tool can return the pattern with only the parts that apply. Each pattern is a file the user can override, like the expert prompt: `.centurion/prompts/pages/<pattern>.md` in the chat's folder replaces the packaged one, so a user or a consuming repo tunes the style of, say, every decision page.
- **Skeleton** (decided in round five): `page_guide` returns the pattern **and a short skeleton in its answer**; it does not write a file. The agent writes the page once with Write, then edits later versions in place. A file written by the tool would cost a Read (Claude Code's Edit refuses files the agent hasn't read) and one Edit per gap: about 9 model calls for a first version against 3.
- **Pictures** (round five, later): the user can attach a picture of the page or of a noted element, and a `look_at_page` tool can ask permission for one. Wanted, but kept out of the first version to hold the scope.
- History needs no new state: the tool call is in the session file, the page is on disk. Fork and rewind keep working.

### 5.2 Where it shows

- A **Page panel** of its own in the right slot of the pane (decided in round two): it takes the place of the Files panel while it is open, with the same resize and per-pane state. Its title bar has the page name, the version menu, `Use | Comment`, reload, open in a browser tab, and close.
- **Earlier versions** (decided in round two): a version menu in the title bar opens any kept version, and the kit marks blocks that differ from the previous version with a quiet tint and a "changed" label. The kit compares the two files itself; the agent does nothing extra.
- **How a new version is made** (decided in round six): the agent the user talks to edits the page it wrote, in place, never from scratch. When `show_page` sees the file changed since it was last shown, the **server** moves the shown version to `.versions/<name>.v<n>.html`; the agent copies nothing.
- **Answered questions** (decided in round six): the **agent** moves them into a settled list in the next version, not the kit. A pick is not always a final decision: it may need a follow-up or new questions first, and only the agent can judge that. It costs an edit per version.
- The transcript gets one quiet line for the tool call ("Opened page: Auth options") that reopens it, lifted out of the work log like plans and visuals.
- The panel reloads when an Edit or Write in the turn touches the file (the Files panel already reacts to those results), keeping scroll and unsent notes.

### 5.3 Isolation

The UI holds the API token, so the page must not run in the UI's origin.
- The panel uses an opaque-origin `srcdoc` iframe with `sandbox="allow-scripts allow-forms"`. A **second origin** on another port serves browser tabs. A capability key in the URL grants access to one page or version.
- The CSP allows inline scripts and styles and bundled data such as fonts. It blocks network access. The app loads Mermaid on demand and sends SVG to the frame.
- The bridge uses a fixed set of `postMessage` messages for theme, layout, notes, answers, navigation and diagram rendering. A diagram request carries source and a document key. The app checks the sending frame and key and replies with the strict-mode rendering or a parse error.
- This is the MCP Apps shape from `docs/visuals-research.md` section 2, so pages could later also come from MCP servers.

### 5.4 The kit

**Built** in `kit/` (demo: `docs/mockups/pages/kit-demo.html`). Centurion inlines the kit in the served document. The page on disk carries its own HTML and visual markup. The panel can render the whole document in a sandbox with an opaque origin.

- **`page.css`** sets the global base: Plex fonts, the theme tokens and the defaults for plain HTML, including headings, links, code, tables and controls. Pages own their layout and any drawings they write in raw HTML. The panel sends the theme to the frame. Copies follow the browser's colour scheme.
- **Shared visuals:** write `<c-visual>` around the same markup used in a reply. The server and the bake wrap it in `<script type="text/x-visual">` so the browser preserves the source. `kit/visual.js` bundles the common parser, renderer and stylesheet. The renderer adds its own controls for `Steps` and highlights related cards and code in `Linked` within one visual.
- **`Code` and `Image`:** the server highlights a verbatim excerpt in context when it can, and bundles images from the agent's roots as data URIs. A served page or copy draws these from the data carried in its HTML. The standalone copy also bakes pasted `<pre><code class="language-…">` and omits highlight.js and the bridge.
- **Mermaid** uses source inside `<pre class="mermaid">`. The kit shows a quiet placeholder until the Page panel replies with a diagram. Drawing errors show the source and the error. Wide diagrams scroll within the page column. A browser tab or standalone copy switches between the two cached SVGs using `prefers-color-scheme`. Without a cached rendering it shows the source as code.
- **`Ask`:** an Ask key identifies the question throughout the page and across versions. The kit keeps selections, Other text and remarks and exposes them through `CenturionKit.answers()` and `setAnswers()`. The bridge sends them to the page chips. The quiet **Copy answers** bar stays with a standalone copy. `settled` takes Choice keys or an answer in words and renders a summary. `<c-contents>` lists sections and each Ask with its live state.
- **Everything else** is plain semantic HTML, which `page.css` styles by default (the paragraph after the `h1` is the lede; lists, tables with `<ins>` and `<del>`, `dl` for short attributes, `blockquote`, `figure`), with identity hues from `data-repo`, `data-hue` or `data-option`. A reusable custom component can be saved to `.centurion/pages/kit/` and listed by `visual_guide`. Copy its HTML, CSS and script into the page to use it.
- **No older vocabulary** (`docs/page-guide-plan.md` step 2): the kit no longer draws the original page tags (`c-decision`, `c-code`, `c-steps`, `c-linked` and their parts), so a saved page that uses them loses them. Existing standalone copies carry their original kit.

- **`bridge.js`** (built; Centurion-only, loads after `kit.js`):
  - *Comment mode*, toggled with `Ctrl+I` or by the host: hover outlines an element (a dashed `--accent-line` outline), a click or a text selection opens a light note card anchored to it: a borderless text area that grows with the text, a quote of the selected words (an element stays outlined instead of being labelled), and one button, Add or Save, plus Delete when editing (Enter saves, Esc cancels; there is no Cancel button). On an element taller than 160 px it opens at the click. Native controls (inputs, buttons, `summary`) stay usable. Each note leaves a **small numbered marker** on its element; clicking it reopens the note to edit or delete it.
  - *What a note keeps*: an element note a short label (`<p> “first six words…”`), a text note the selected words; both the section heading and a selector that matches the page as written (kit-made wrappers left out, ids where they exist), and the source line when the server marks elements with `data-c-line`.
  - *Messages* (`{ channel: 'centurion-page', type, … }`, only with `window.parent`): the page sends `ready` (title, decisions, mode), `mode` (the user pressed `Ctrl+I` inside), `notes` and `answers` (the whole list after every change); the host sends `theme`, `mode`, and `notes` and `answers` to restore them after a reload. The frame reports the restored answers that apply to the loaded version.
  - *Without a parent* the kit's bar shows the notes count, a `Use | Comment` switch and **Copy answers** (answers, then notes), and notes are kept in `localStorage`.
  - A page's own widgets report answers with `CenturionKit.answer(key, question, text)` (`{ key, question, text }` in the answers list, after the decisions; restored by `setAnswers`). This replaces the `centurion.queue()` idea above.
  - With the panel (built): the host restores the scroll (`scroll` both ways), measures the layout (`measure` → `layout`), `Code` and `Image` are baked on the server from the agent's roots, and elements carry `data-c-line` marks (5.6).

### 5.5 Where the input goes

The ask is "add it to the next message". That fits the composer:
- Notes and answers appear as **chips above the composer** (`Auth options · 2 notes · 1 answer`), each removable, kept per browser like the draft.
- Enter sends the typed text with the chips appended as one structured block.
- **What the block holds** (decided in round three, "words and where"): the page path and version, each answer, and each note with where it is: its section, the source line (the server marks elements with their line when it serves the page) or, where there is none, an element id or a short CSS selector. A note on a **text selection** quotes the selected words. A note on an **element** gets only a short label (its tag and first few words), never the element's full text, so the agent's context stays small; the agent opens the file at the line for the rest.
- A page may also offer its own **Send** for decision pages, delivering only the answers, like question sets.

This touches the rule **"decisions never mix with chat"**: question sets and plans deliver only the structured choice, and Enter sends only what was typed. Decided (section 7, question 1): the chips get their own **Send answers**, which delivers them alone, and Enter attaches them to the typed text. So whether they mix is the user's choice per message.

### 5.6 As built

- **Tools** (`src/display.ts`): `show_page` resolves the path inside the agent's roots (its folder, then its task folder or its chat's), refuses non-HTML and pages over 600 KB, runs the text checks (`src/pagecheck.ts`: running text over about 90 words, paragraphs over 3 sentences, prose over about 650 words, lists over 7, tables over 12 rows, an Ask over 4 choices, unknown `c-` tags, the removed page tags and classes (each named once, with its replacement), a `dl` value past about a line, banned CSS, colours written out, `<details open>`, preselected inputs, emoji, network and linked files), parses each visual strictly, and checks its links, images and Code against the shared reply checks. It keeps the version, opens the page and returns the warnings, the layout check and the line telling the agent not to repeat the page. Its result names the version and the absolute path, which the transcript line reads. Tests: `scripts/test-pages.mjs` (`npm run test:pages`).
- **Versions** (`src/pages.ts`): every version `show_page` shows is copied to `.versions/<name>.v<n>.html`, the current one included (a copy is made only when the file differs from the last one). That needs no state: the version menu lists them, and the current file is "current" when it equals the last copy, "edited" otherwise.
- **Serving: the panel uses srcdoc, not the second origin.** The desktop app's browser refuses a frame from another port on 127.0.0.1 (`net::ERR_BLOCKED_BY_CLIENT`) while it opens the same URL as a tab. So the panel fetches the served document from the API (`GET /api/agents/:id/page/document`) and loads it as the `srcdoc` of a frame sandboxed with `allow-scripts allow-forms`: an opaque origin, so the page still can't read the UI's storage or token, and the CSP comes as a meta tag (`connect-src 'none'`, no network). The second origin (`pagesPort`, 0 = a free port; `/p/<key>`, a capability key per file that grants only that file, CSP header with `sandbox allow-scripts allow-forms`) is what **Open in a browser tab** uses. The server adds `data-c-line` marks and bakes visual assets from the agent's roots. Raw HTML images need inline SVG or `data:` URIs.
- **Layout check:** `show_page` emits the `page` event and waits up to 8 s (not at all when no UI is connected). A pane showing that agent opens the page (the Page panel replaces Files) and, once the bridge is ready, sends `measure`. The bridge waits for fonts and for Mermaid diagrams to draw or show their error fallback, then reports the layout. Two animation frames, with a timer fallback, give the document time to settle. The panel posts the result to `POST .../page/layout`. It reports overflow outside scrolling boxes, clipped text and overlaps between blocks.
- **Panel** (`ui/src/PagePanel.tsx`, `ui/src/pageStore.ts`): per pane like Files (width, the page and version in `localStorage`); title bar with the name, the version menu, `Use | Comment` (Comment only on the current version), reload, open in a tab and close. It sends the theme (and follows changes), restores notes, answers and the scroll after a reload, and reloads on the `page` event and after an Edit or Write of the file.
- **Chips** (`ui/src/Composer.tsx`): one per page with notes or unsent answers, `<name> · n notes · n answers`, kept per browser in `localStorage`. Enter sends the typed text plus a block per page; **Send answers** sends the blocks alone and leaves the typed text. A sent or removed chip clears the page's notes and marks its answers as sent (the page keeps showing the choices; a changed answer counts again). The block: `[Page <path relative to the agent's folder> · version n · “title”]`, `Answers:` (question [key]: picks with keys, Other, remarks), `Notes:` (`n. [section] on <label or “quote”> (line n or selector): text`).
- **Links and open questions:** file and expert links go through the bridge to the panel. Web links open in a tab. The page chip counts open questions and the answers block names them under **Not answered**.
- **Former kit blocks:** the classes added after the first round (`p.c-lede`, `dl.c-facts`, `ol.c-assume`, `dl.c-risks`, `table.c-compare`, `span.c-state`) are removed (`docs/page-guide-plan.md` 4.5): agents put prose in their label and value grids. What stayed useful is the `State` and `Assumes` visual components and the plain-HTML defaults. `<c-contents>` lists the page's `h2` sections with each question's state (Open, Answered, Settled), live. Use `settled` on an Ask to record a decision in the next version.
- **Layout at panel width:** when the panel is wider than about 560 px (or has no size), it also renders the page in a hidden frame 520 px wide (`NARROW_PAGE_WIDTH`) and sends both measurements in one report (`narrow`); `show_page` lists issues seen only there as "at 505 px only".
- **Export** (`docs/visual-blocks-plan.md` 3.10): **Save as HTML** in the panel (`GET .../page/export`, the version shown) and the `export_page` tool write the standalone copy; `export_page` only to an `.html` path inside the agent's folders and outside `.centurion/pages/`, over an existing file only with `overwrite`. The current version carries the answers the panel last reported (`POST .../page/answers`, kept in memory), as choices the reader can still change. Below 480 px of panel width the title bar takes two rows: the name and Close, then the controls.
- **Mermaid** (`docs/visual-blocks-plan.md` 3.11). The panel uses the app's shared strict-mode renderer and redraws diagrams when its theme changes. The panel reports both SVGs to `POST .../page/diagrams`. The manager keeps them in memory by page and diagram source for tabs and exports. **Save as HTML** waits for those reports before downloading. `export_page` reports how many diagrams it left as source. `pagecheck` warns at the source line when a Mermaid block has an unknown diagram type.
- **The guide became `visual_guide`** (`docs/visual-blocks-plan.md` step 2): `page_guide` is gone; `visual_guide({ task, pattern, target: "page" })` returns the shared writing rules (`guide/writing.md`), the HTML design part (`guide/html.md`), the shared visual components (`guide/components.md`), the page rules (`guide/page.md`), the pattern's shared sections and its page part with the skeleton (`guide/patterns/<pattern>.md`), and the saved components. Replacements are per file in `<prompts>/guide/` (the old `pages/` names don't apply). The shared parts go out once per session (`Manager.guideSent`, which also records which parts). `show_page`'s description is a constant in `src/display.ts`.
- **Shared visual checks and rendering:** `pagecheck` maps strict parse errors and reference checks back to lines in the HTML source. The panel and the export draw the same components and keep Code, Steps, Linked and Ask working at either width.
- **Not built yet:** the kit's "changed since the last version" marks (5.2) and pictures (5.1, later).

## 6. The guide for the agent

This is the part that makes or breaks the feature, so it is drafted here before any code.

**The guide itself is written** in `guide/` (it was `guide/pages/` until `visual_guide` replaced `page_guide`, 5.6): the `show_page` description every agent carries holds the few hard rules; `visual_guide` with `target: "page"` returns `writing.md` (reading order, writing, disagreement, the budget, the Never list, shared with replies), `html.md` (the look), `components.md` (shared markup), `page.md` (page rules and plain kit blocks) and the pattern file (`patterns/decision.md`, `plan.md`, `explanation.md`, `review.md`, `report.md`), each with its skeleton. Each rule is stated once, a pattern only for what is specific to it (a test session showed the repetition cost about 1.5k tokens per call). The sections below are the decisions it follows.

### 6.1 When to make a page

- **By default only when the user asks** (decided in round two). The tool stays available to every agent and is never blocked, so an agent may still make a page on its own when it clearly helps. A consuming repository can widen this in its own guidance or skills (for example "make a page for every plan").
- A page fits when the user has to **understand a structure or make a decision**: comparing options, a plan before implementing, an investigation's findings, a review, a report of what several experts did.
- A ```visual block for a small picture inside the reply. A Markdown reply for answers under about 150 words. Never a page for a single fact.
- One page per topic, updated in place on follow-ups (the panel reloads), not a new file each round.

### 6.2 Patterns

Each pattern has a skeleton the agent fills, adapted from lavish's playbooks and Thariq's gallery:

| Pattern | Opens with | Body | Ends with |
|---|---|---|---|
| **Decision** | The question, in one line, and the recommendation if there is one | Options as **outlined tiles** (round six): radio visible, a thin outline, a soft accent outline when chosen (not the full accent, and no fill); facts aligned under each title; costs as visible as benefits; a sketch per option when a picture helps | The choice controls, always with an **Other** answer in free text and a remark (round three), placed inside the chosen option rather than as a separate field below (round four); what happens after each choice |
| **Plan** | Goal and the change in one sentence each | Before / after, a diagram or tree of what is touched, steps as a real sequence | Risks and open questions, each with its options |
| **Explanation / investigation** | The answer in one sentence | Only the relevant slice: a diagram, the code that proves it, verified facts apart from guesses | What was left out and where to look next |
| **Review** | Verdict and the 1 to 3 things that matter | Findings next to the code they are about, by severity | What to check by hand |
| **Report** | What is done, what is not, what needs you | One row per track or item, with state | Next steps |

**Beyond a document** (decided in round two): the guide encourages two interactive forms on top of a plain document. **Step through** for sequences (how a bug happens, how a request flows): one picture, Next and Back, a caption per step, later steps ghosted. **Linked** for explaining code: parts of a picture and lines of code highlight each other on hover. Before / after toggles and live inputs are allowed but not pushed. The round-two page (`.centurion/pages/pages-round-2.html`, not in git) has working examples of all four.

**Colour** (decided in round two): state hues and the accent keep their meaning, and things a page names (repos, options, lanes) each keep one **identity hue** across the page, the same hues Centurion uses for repos. A repo's hue comes from the kit (`data-repo`), never from the agent's guess.

**Width:** pages are desktop only and keep a column of about 760 px, so they fit in the panel next to a chat and read the same full screen. They are checked at the panel width and full screen, never designed for phones.

### 6.3 The budget

Concrete numbers, checked by the tool:
- **The first screen** answers what the page is about and what is asked of the user. No hero, no title banner taller than the content under it.
- **Prose**: at most 3 sentences per paragraph and about 60 words of running text per section before something visual (a list, a table, a diagram, code, a choice). About 500 words of prose per page. Cut before folding: `<details>`, which starts closed, holds only what is optional (sources, raw output, edge cases), since folded text is mostly unread.
- **Headings and labels**: headings are claims, so read alone they tell the story; card and row titles a few words; the first words of every block carry its point.
- **Options**: at most about 4 per question before grouping or splitting it.
- **Lists**: at most 7 items before grouping. Tables: summary above, at most about 12 rows before splitting or folding.
- **Diagrams**: at most about 10 nodes; bigger ones get an overview plus details.

### 6.4 Not on a page

Coloured left borders and accent rails; a card around every block; identical card grids; stat tiles unless the numbers are the point; uppercase or letter-spaced labels and eyebrows; `01 / 02 / 03` for things that aren't a sequence; emoji as markers; gradients, glows and glass; every section fading in; pull quotes; colour without meaning (colour is state, action or identity, as in the app); repeating the same point in a summary box, the body and a closing recap.

### 6.5 Lessons from the sparring rounds

The rounds in `.centurion/pages/pages-round-*.html` (not in git) were written by hand with these rules, and the user's reactions are the best test of the guide so far:
- **Custom visuals are the point.** The best-liked parts were drawn for their topic: the flow sketch of where each option's answer travels (round one), the cost counter drawn to scale, the step-through of tool calls. Later rounds leaned on the same components (tiles, step bars) and felt flatter. Kit components frame a page; they never replace the explanation. The guide encourages a visual made for the topic **wherever it explains better** than a standard component, without making it a rule: a forced picture is decoration. Its examples show variety, not one template.
- **No floating text, findings included.** A research summary laid out as a grid of short paragraphs (round six) is still a wall of text. Points that compare get aligned rows; points that connect get a diagram; sources go in one quiet line, not under every point.
- **Colour stays quiet.** The accent marks what you act on, softly: a chosen option gets an accent-line outline, not the full accent and not a fill. Identity hues tint options and sketches.
- **Every question has Other and a remark**, inside the option.
- **Recommendations are labels, not defaults.** No option is preselected (design-system research, round six).

### 6.6 Before calling the tool

Read the page back once against the budget; make the first screen say the answer; check that every choice says what happens next; then call `show_page` and fix what its warnings name.

## 7. Open questions

1. ~~**Answers in the message**~~: decided, **C**. Notes and answers become chips on the composer. Enter sends them with the typed text; the chips' own **Send answers** delivers them alone, like a question set. The "decisions never mix with chat" rule gets a line for pages: mixing is the user's choice per message.
2. ~~**The look**~~: decided. `page.css` carries Centurion's tokens and global type; each page does its own layout and visuals (5.4). Still open: a page that mocks another project's UI may need that project's styles on top.
3. ~~**Where the patterns live**~~: decided, a short description plus `page_guide({ pattern, task })`, with user-overridable pattern files (5.1).
4. **Helpers:** wanted, as long as pages still work standalone (5.4). Which ones to ship first is not yet picked; the proposal is steps, linked and code from a file.
5. ~~**Where pages are written**~~: decided. By default in **`.centurion/pages/`** of the chat's folder (kept out of git). Before the agent writes a new version of a page, the previous one is copied aside, so the user can go back. To keep a final version, the agent copies it out of that folder. A repository's own instructions (its CLAUDE.md or prompt) can name another place; the guide's default gives way to them, and the tool accepts any `.html` inside the agent's roots.
6. ~~**Pointing at things in Comment mode**~~: decided, **both**. A click comments on an element; a text selection, when there is one, comments on exactly those words.
7. ~~**What the agent receives**~~: decided, words and where, kept short (5.5).
8. ~~**Fonts of a kept page**~~: decided in round six, bundled with the kit and inlined into the standalone copy (about 150 KB), so it looks the same everywhere and works offline.

## 8. How to find out if it works

The research says the guide matters more than the code, so the first step is to test the guide, not to build the panel:
1. Write `page.css` and the guide (6.1 to 6.6) and three sample pages by hand: a decision, a plan, an investigation, using real past Centurion work. **Samples done** in `docs/mockups/pages/` (`decision.html`: open questions 1 and 5 as selectable options with flow sketches; `plan.html`: this feature's plan; `investigation.html`: the resumed-process cost bug fixed in 9f91d1f). Serve the folder over HTTP to view them (the `mockups` entry in `.claude/launch.json`), since the pages load `page.css` by a relative path.
2. Give the guide to agents on Haiku and Sonnet with real tasks, open their pages in a browser, and compare against the samples and the budget. Tune the guide and the density check until the pages pass without hand edits.
3. Then build the tool, the panel, the bridge and the composer chips (built, 5.6).

## Sources

- [lavish-axi (README, skill, `src/design-reference.js`, `src/playbooks.js`)](https://github.com/kunchenguid/lavish-axi)
- [visual-explainer (SKILL.md, references, templates)](https://github.com/nicobailon/visual-explainer)
- [Plannotator](https://github.com/backnotprop/plannotator), [plannotator-visual-explainer skill](https://tessl.io/registry/skills/github/backnotprop/plannotator/plannotator-visual-explainer)
- [Thariq Shihipar: Using Claude Code: The Unreasonable Effectiveness of HTML](https://claude.com/blog/using-claude-code-the-unreasonable-effectiveness-of-html), [example gallery](https://thariqs.github.io/html-effectiveness/), [Simon Willison's notes](https://simonwillison.net/2026/May/8/unreasonable-effectiveness-of-html/)
- [Anthropic: Improving frontend design through skills](https://claude.com/blog/improving-frontend-design-through-skills), [frontend-design SKILL.md](https://github.com/anthropics/skills/tree/main/skills/frontend-design), [Prompting for frontend aesthetics](https://platform.claude.com/cookbook/coding-prompting-for-frontend-aesthetics)
- [good-html](https://www.skills.sh/duyet/skills/good-html), [html-artifacts](https://dogum.github.io/html-artifacts/)
- [NN/g: How users read on the web](https://www.nngroup.com/articles/how-users-read-on-the-web/), [NN/g: F-shaped pattern](https://www.nngroup.com/articles/f-shaped-pattern-reading-web-content/), [plainlanguage.gov: web guidelines](https://www.plainlanguage.gov/guidelines/web)
- `docs/visuals-research.md` (MCP Apps, `show_visual`), `docs/ui-design.md` (the design rules the kit would carry)
