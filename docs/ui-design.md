# UI design: "quiet instrument"

The design language and the main UI patterns of Centurion, the agent manager. All UI work follows this guide. It replaces the v1 look (a VS Code clone with default styling: blue selection, uppercase labels, raw paths, tinted message boxes with a coloured left border). Where a pattern needs data the backend lacks, the section says so.

How to use it:
- **The rules here are the source of truth; the code holds the values.** Once a step is implemented, `ui/src/styles.css` is where colours, sizes and radii live. This guide keeps the rules (what each surface and colour is for, what to avoid) and should not repeat values that already exist in the CSS.
- **The mockups are a sketch, not a spec.** [Design canvas](https://claude.ai/artifact/ABUojRVXjKyeR8j5vc1ohJ): orchestrator view in dark, a running expert in light with the model picker open, the overview, the design language sheet, a track plan before and after Start, and a question set. The data in them is sample data. When the real UI and the mockup disagree, for example spacing that feels cramped with real transcripts, fix the UI sensibly and update this guide, not the canvas.
- **Keep it current.** When a change alters a rule or a pattern here, update this guide in the same commit, and mark the step done in the implementation plan (the last section).

## 1. Direction

**A calm control room for a team of agents.** The app is a place where you supervise several agents at once, so it should read like an instrument: quiet chrome, dense where it helps, and loud only when something needs you.

Three ideas carry the design:

1. **Colour always means something.** The chrome is warm graphite (dark) or warm paper (light). Colour comes in three kinds, and each says one thing:
   - **State**: blue, green, amber and coral, only for running, done, waiting and failed.
   - **Action**: one aqua accent for what you can act on: the selected row, focus rings, the send button, primary buttons, links and checkboxes. Never for state, never as decoration.
   - **Identity**: the same six hues tell agents apart. An expert's mark is tinted in its repo's hue (and so is the repo name on delegations), so experts in one repo share a colour; a chat's mark is filled in a hue from its name. You recognise agents without reading. Never a dot, since dots are state.

   The first version had state colour only, and with nothing running the whole app read as gray. Purple may appear among the identity hues, but it is not the app's theme colour.
2. **The transcript is a document, not a chat log.** Agent prose sits in a centred reading column with no container. Tool calls collapse into one "worked for 18s" line per run of steps. Only messages *into* the agent and links to other agents get a surface.
3. **The hierarchy is the product.** Delegations to experts are live objects in the orchestrator's transcript, the sidebar is a team roster, and moving between parent and child is one click or `Alt+←`. No other agent UI does this well (see `ui-research.md`).

What it deliberately avoids: coloured left borders, a tinted box per role, cards around everything, gradient or "AI sparkle" decoration, emoji status, ALL CAPS labels, pill badges on every row, VS Code's blue-on-grey, and a purple theme.

## 2. Layout

```
┌──────────────────────┬──────────────────────────────────────────────────────┐
│ Centurion          + │ [TS] test2 / [RS] restaurant-summary   restaurant  $0.009  ◔ 3%  ⋯ │
│ ⌕ Search or jump  ^K │ Idle · replied 4 min ago                                │
│                      │──────────────────────────────────────────────────────│
│ Needs you            │           ┌ You · 11:20 ───────────────────┐          │
│  [WC] web-checkout ● │           │ Gather some basic stats…       │          │
│                      │           └────────────────────────────────┘          │
│ checkout-redesign    │           ⌄ Worked for 18s · 3 commands               │
│  │ [AC] api-contracts│           Project stats …prose…                       │
│  │ [WC] web-checkout │           Done in 42s · $0.004                        │
│ test2                │                                                       │
│  │ [RS] restaurant…  │           ┌──────────────────────────────────┐        │
│                      │           │ Message restaurant-summary        │        │
│ 2 running · $1.24    │           │ Enter to send          [■] [↑]   │        │
└──────────────────────┴───────────┴──────────────────────────────────┴────────┘
```

- **No activity bar.** Files are a panel inside each pane (section 6a), since they belong to an agent's folder and a split shows two. A Tasks view, when it comes, may still become a segmented control at the top of the sidebar.
- **Sidebar (264 px)**, one step darker than the main area, so it recedes. From top to bottom: app name, the desktop-alerts bell and **+**, a search field that opens the Ctrl+K switcher, a **Needs you** group (only when non-empty), then the orchestrators with their experts indented beneath on a hairline, and a footer with global counts and spend. **Needs you** holds what is waiting on you: failed or interrupted agents, orchestrators whose last reply you haven't read (it is your turn; an expert's reply goes to its orchestrator, not to you), and later plans and question sets. Rows there repeat the tree's rows with the time on the right. The search field opens a switcher (`Ctrl+K` from anywhere) that finds agents by name, folder or orchestrator.
- **New expert.** A chat row's right-click menu and the chat header's `⋯` menu have **New expert**: a form under the chat in the sidebar with name, folder (typed, or picked from recent folders: every folder an expert has used, newest first) and an optional first message. The chat isn't told.
- **Archiving.** Hovering a row shows an archive button next to its expander; right-clicking a row opens a small menu (Open, Open in split, Archive). Archived experts of a live chat sit in a folded `Archived · n` row under the chat. Archived chats go to one folded `Archived · n chats` group at the bottom of the tree, below a hairline, each folded with its experts; their rows are dimmed. The switcher still finds them.
- **Scheduled.** The Scheduled group sits between chats and Archived. Each task has a clock mark, next run or state line, and recent new-chat runs nested under it. Its + opens the task form.
- **Main area**: a two-line header, the transcript in a centred column (max 760 px of prose), and a floating composer.
- **Split view**: the main area holds one or two panes, each a full agent view. Drag a sidebar row onto the main area (the outer thirds split, the middle replaces; when already split, each half replaces its pane), use **Open in split** in the row menu, or Shift+Enter in the switcher. While dragging, an `--accent-soft` zone with a hairline shows where it lands. The focused pane gets the keyboard (Esc, Alt+←, Ctrl+O) and the sidebar's selected wash; the other pane's agent gets a fainter wash, and that pane's title and status step back to `--text-3`. A divider between the panes resizes them (double-click resets it), and each header gets a close button. Panes narrower than 620 px get the narrow header (no cost, context number or folder name; the folder chip keeps its icon). The layout is per browser.
- **Narrow (< 900 px)**: the sidebar becomes a drawer opened from a menu button in the header; the composer spans the width. A split shows one pane at a time, with a switch between the two above it.
- **No agent selected**: an **Overview** instead of the empty welcome text (section 6).

## 3. Visual language

### Colour

Warm neutrals; avoid blue-grey. The values below are the starting point for step 1; after that, the theme variables in `ui/src/styles.css` are authoritative and this table can shrink to the token names and their use.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--canvas` | `#131211` | `#FBFAF8` | Main area |
| `--sunken` | `#0B0A09` | `#F3F1EE` | Sidebar, code blocks |
| `--raised` | `#1D1C1A` | `#FFFFFF` | Composer, menus, delegation objects |
| `--fill` | `#262422` | `#E9E6E1` | Hover, your messages, selected row |
| `--line` | `#2B2926` | `#E4E1DC` | The few hairlines left |
| `--text` | `#ECEAE6` | `#1C1B19` | Primary text |
| `--text-2` | `#B3AFA8` | `#5E5A54` | Secondary text |
| `--text-3` | `#8A867F` | `#6F6B64` | Meta, timestamps (still ≥ 4.5:1) |
| `--running` | `#6AA8FF` | `#1F6FEB` | Running, in progress |
| `--done` | `#63C98A` | `#1E8A4C` | Finished with an unread reply |
| `--waiting` | `#E8B04A` | `#9A6200` | Queued, interrupted, a plan waiting for you |
| `--failed` | `#FF7A6B` | `#C2392A` | Failed, denied, errors |
| `--accent` (+ `-text`, `-soft`, `-line`, `--on-accent`) | aqua | deep teal | What you can act on: selection, focus, send, primary buttons, links |
| `--id-0` … `--id-5` (`-bg` / `-fg`) | rose, plum, clay, steel, lavender, sand | same, light tints | Expert marks by repo (`repoHue()`), chat marks by name (`nameHue()`), both in `status.ts`; `--id-on` is the text on a filled chat mark |

The dark surfaces step further apart than the first values above (see `styles.css`), so the sidebar, your messages and raised objects separate by tone alone. Keep identity hues away from the state hues (no green, blue, amber or coral, and no teal next to the accent).

Primary buttons and the send button are the accent with `--on-accent` text. An empty composer's send button stays readable (`--fill-2`), not faded. The focus ring is a 2 px accent outline at 70 % with a 2 px offset; the composer gets a 1 px accent ring while focused.

### Type

- **IBM Plex Sans** for UI and prose, **IBM Plex Mono** for code, paths, costs, durations and token counts. Both bundled with `@fontsource` (the app runs offline). Fallback: `Segoe UI Variable`, `system-ui`.
- Numbers use tabular figures, so costs and timers don't jitter.
- Scale: 11.5 (mono meta), 12.5 (secondary), 13.5 (UI), 15 / 1.65 (prose), 17 (agent title), 24 (overview headings). Weights 400, 500 and 600 only.
- Sentence case everywhere. The only small caps-like label is the sidebar group header, set in 11.5 px mono at `--text-3`, not uppercase sans.

### Space, shape, depth

- 4 px grid. Sidebar rows 30 px (two-line rows 44 px), header 64 px, transcript blocks 20 px apart, turns 32 px.
- Radii: 6 px controls, 10 px objects, 14 px composer, full for status dots.
- Depth comes from surface tone, not borders. Shadows only on things that float (composer, menus, switcher): `0 8px 24px rgb(0 0 0 / .18)` in light, a 1 px inner highlight plus a darker shadow in dark.
- Hairlines only where tone can't separate (the header bottom edge, table rows).

### Icons and motion

- One stroke icon set: Lucide, 16 px, 1.75 stroke (thin enough to stay quiet, thick enough to stay crisp at 14–16 px). `ui/src/icons.tsx` re-exports the icons the app uses under its own names.
- Motion is functional: 120–160 ms ease-out for hover and expand, a rotating arc for running, a soft shimmer on the live status text, and meters (the context ring, plan and question segments) easing to their new value. All of it off under `prefers-reduced-motion`. No motion in the sidebar's ordering: rows that move between groups jump, since a monitoring sidebar that slides draws the eye all the time.
- Selected text is the accent at about a third, stronger than `--accent-soft` (which marks selected diff lines). Prose wraps with `text-wrap: pretty`; headings, plan titles and questions with `balance`.
- Scrollbars are a quiet grey in both themes; only inner scrollers (code, diffs, trees, tables) are thin, so the transcript's and panel's stay easy to grab.

**The browser tab.** The title is `(n) <agent> · Centurion`, with `n` the Needs you count, and the favicon gets a ringed dot: amber when something needs you, blue while agents run (`ui/src/tabStatus.ts`). Both are static. An agent on screen only counts as seen while the window is in view (visible and focused), so a reply that lands while you are elsewhere stays unread.

## 4. Agents and status

**Agent mark.** Every agent has a 22 px mark with a two-letter monogram from its name. Orchestrators (chats) are filled in their own hue (from the chat's name, since they all share one folder) with `--id-on` letters. Experts are tinted in their repo's identity hue with letters in the same hue, so every expert in `restaurant` looks alike; an expert without a known folder is sunken with a hairline. The selected sidebar row is an `--accent-soft` wash.

**Status on the mark.** A 8 px dot on the mark's bottom-right corner, with a ring in the background colour so it reads on any surface. Status never relies on colour alone: each one also has a shape or a word.

| State | Mark | Sidebar second line |
|---|---|---|
| Running | A small blue arc spinning in the corner instead of the dot | `Running Bash · 1m 12s` |
| Waiting on experts (orchestrator, derived from experts working on a message that reports back to it) | Hollow blue dot | `Waiting on 2 experts` |
| Queued | Amber dot | `2 queued` |
| Finished, unread | Green dot, name in 600 weight | `Replied 2 min ago` |
| Failed | Coral dot | `Failed · Command exited 1` |
| Interrupted | Hollow amber dot | `Interrupted` |
| Idle, seen | No dot | `Idle · 4 min ago` |
| Stopped | Hollow grey dot, name dimmed | `Stopped` |

| Plan waiting for you (orchestrator) | Amber dot, row in Needs you | `Plan ready · round 1, 4 tracks` |
| Questions waiting for you (orchestrator) | Amber dot, row in Needs you | `3 questions for you` |
| Permission waiting for you (any agent) | Amber dot, row in Needs you | `Needs permission · Bash` |

Orchestrator rows add a roll-up of their experts on the second line when collapsed (`2 running · 1 failed`), so trouble shows with the tree closed.

**Folder on every expert row.** The first line of an expert row is its name followed by the last part of its folder in mono `--text-3` (`web-checkout  shop-web`). The name truncates first; the folder always stays visible. The full path is in the tooltip and in the header's repo chip. Chat rows show it the same way only when the chat runs outside the default folder (`orchestratorFolder`); in the default folder they leave it out.

## 5. Transcript

The transcript column is centred, 760 px max, with prose at 15 px. It follows the bottom while you are there (within 80 px), also when content grows in place (streamed prose, diagrams, images, subagent steps). Scrolled up, it stays put; when new items arrive or the running turn grows below, a `--raised` pill with a float shadow, `↓ New activity`, sits centred above the composer and jumps back (instantly, then follows again). Sending a message always brings you back to the bottom. Item by item:

- **Messages into the agent** (from you, the orchestrator, or the manager when it is a real prompt) sit in a `--fill` block with a 12 px radius and no border. A speaker line above it: mark, name and time (`You · 11:20`, `[TS] test2 asked · 11:18`). Long ones fold after 8 lines.
- **Agent prose** has no container. Markdown with real typographic care: 1.65 line height, headings at 15/17 px 600, tables with hairline rows and no outer border, inline code on `--fill` in Plex Mono, code blocks on `--sunken` with a language label and a copy button.
- **Work log.** Consecutive tool calls between two pieces of prose collapse into one line: `⌄ Worked for 18s · ran 3 commands, read 2 files`. Expanded, it is a vertical list of steps on a thin timeline, each with an icon, a human label and the duration:
  - Bash shows its `description` (`Count tracked files`), with the command one click deeper.
  - Read, Grep, Glob and Edit show the file name or pattern (`Read auth.ts`, `Searched "token" · 12 hits`).
  - Edit and Write open a real diff with line numbers and +/- counts.
  - A running step shows a live timer; an error step is coral and stays closed until opened, since agents often recover from failed calls. Failures never open a work log or subagent line by themselves; the group header shows `· N failed` instead.
  - Verbose mode (Ctrl+O) expands all work logs and shows inputs and outputs.
- **Delegations.** `create_expert` and `message_expert` render as one object on `--raised`: the expert's mark, `Asked restaurant-summary` with its repo (the repo name in its identity hue), the first line of the message, and a live status line below (`Working · 32s · Running Bash: Run the e2e tests`, `Replied after 1m 52s`, `Failed: <error>`), with an **Open** button. Consecutive delegations stack with an 8 px gap. When the matching manager notification and `get_expert_output` arrive, they fold into the same object (`Replied · reply read`), instead of showing as three separate items. This is the signature element of the app. Matching is client side: a notification or read goes to the latest delegation to that expert; the reply is the expert's first reply after the message was sent. Only the latest delegation to an expert follows its live state; older ones show how they ended. A delegation that starts a plan track (the first one with that `track_id` since the last plan) is not an object but one hairline line, like a subagent line: the mark, `Started say-hi for track 1`, repo and `model · effort`, the message's first line (click shows it all) and a **Round 1 ↑** link on the right that scrolls to the round tracker and flashes its outline. The tracker already shows that track's live state and reply, so the transcript doesn't repeat it. Later messages to the same expert, and delegations without a track, are full objects.
- **Manager notifications** that don't match a delegation are a single quiet event line with an icon: `restaurant-summary finished its turn · 11:21`.
- **Turn footer.** After each turn, a mono line in `--text-3`: `✓ Done in 42s · 3 tools · $0.004`, the check in `--done`. Interrupted turns say `Interrupted by you`; failed turns put the error text there in coral. Footers come from the record's last replies (each has `durationMs` and `costUsd`), tied to turns by time: a reply belongs to the last turn that started before it. Older turns, beyond the last 20 replies, have no footer. Claude Code's own `[Request interrupted by user]` marker is hidden, since the footer says it.
- **Subagents.** An Agent / Task call is its own line, not a step in a work log: a hairline outline (no surface, lighter than a delegation), a 22 px sunken mark with the bot glyph, `Subagent` (or its type) in `--text-3`, the description, and on the right the live progress summary with tool count and timer (`Reading the auth module · 4 tools · 32s`), `Done in 12s · 3 tools`, `Running in the background`, or `Failed · why` in coral. It opens to the prompt (folded after 4 lines), its steps as a work-log list, and its reply as prose. Background subagents' hand-backs and notifications fold into the line instead of showing as messages.
- **Fork and rewind.** Hovering a message shows two icon buttons at the end of its speaker line: fork (a new agent with the conversation up to the end of that turn, opened in the pane) and rewind. Rewind asks in place on a raised strip (`Drop this turn and the 2 after it? The message goes back into the composer. Files are not changed.`) and is disabled while running, queued or waiting on a permission. On touch screens the buttons are always visible. In a fork, plans and question sets of the original show as one `--text-3` line.
- **Thinking** is a step in the work log (`Thought` and its first line); the full text opens on click.
- **Visuals** (` ```visual id=… ` blocks in a reply, and `show_visual` calls in old transcripts) sit where the agent put them, drawn from its markup (`src/visual.ts`) by our own renderer, never from code it wrote. There is one renderer for replies and pages (`src/visualrender.ts`, styled by `src/visual.css`; `ui/src/Visual.tsx` mounts it, a page's `<c-visual>` draws with it), so a visual looks the same in both: the stylesheet writes out the transcript's prose rules for pages, and the tokens have the same names in `styles.css` and `page.css`. A block is a figure between paragraphs (20 px above, 22 px below); a later block with the same id replaces it in place and the correction message itself draws nothing. While the turn runs, a block the lenient parser finds broken shows a quiet `Drawing…` line (the fix may still come); after the turn it draws what it can, with `Couldn't draw part of this` in `--text-3` and the Source toggle shown. In the Files panel a ```visual block stays code. No container: a quiet title line in `--text-2` (old calls only) and a **Source** toggle that shows on hover; a block without a title puts the toggle in the space above it. The look comes from depth, not from the agent: a card in a row or column is a 10 px `--raised` box with a hairline; inside a card, a one-line card (title, icon, badge) is a row without a box, its children indented under the icon, and a card with a body, children or a number is a sub-card on an 8 px tile a step darker than the card (`--sunken` mixed into `--raised`; a tile inside a tile is `--raised` again), so side-by-side items read as separate things. Rows are a grid that wraps (cards 150 px and wider); an arrowed row is a left-to-right flow that turns top-to-bottom below 520 px (a container query); a plain row inside an arrowed column is a branch, with a bar the arrows hang from. Arrows and their labels are hairline `--text-3` with a small chevron head. Colour comes only from `tone` (the icon and a key number in the state hues; `accent`, the recommended or new thing, also turns the box's hairline `--accent-line` and its badge `--accent-soft`) and `repo` (the repo name in its identity hue). A tone without an icon gets one (check, cross, warning, loader), so it never rests on colour alone. Linked titles are underlined in `--accent-line` with a small arrow: an expert opens its transcript, a file opens in the Files panel, a URL a new tab. A card head wraps under a long title: meta, badge and chevron move together to the right of the next line. An old call the tool refused stays a failed step in the work log (`Visual not shown`).
  - **Rows lead with their claim.** A card row's title says what is true and its body or meta is the evidence; a label column is only for short attributes (branch, took, a limit), never a topic with prose beside it. Pros, cons and risks carry their tone.
  - **State** is a 7 px dot in the state's hue and a word in `--text-2` (13 px, 500), never colour alone and never a box: running, done, waiting (needs you) or failed. It stands on its own or inside running text, where the dot sits a little closer to its own word. A block of only States is a plain line of them, without a Source toggle; on a page it sits inline, such as in a table cell.
  - **Assumes** is a numbered list under a quiet `Assumes` label (12.5 px `--text-3`), the lines in `--text-2` at 13.5 px, one line each, under the conclusion they support. No box.
  - **HTML figures** (` ```html id=… `) are for custom drawings and interactions such as a slider. They mount as the reader scrolls to them and take the height of their content. The sandboxed frame uses the kit's typography and theme tokens and sits in the prose column. **Source** shows the fence's contents. HTML shares the ID replacement, **Drawing…** and partial-render behavior of visual blocks. In a Markdown file preview the fence stays code.
  - **Details** (`<More>`): a chevron at the end of the line opens text and code in place, under the title. Nothing opens by itself.
  - **Trees** look like the Files panel's tree: 26 px rows, chevrons, hairline indent guides, no underlines. A row that does something (folds, opens details, opens a link) gets the panel's hover fill; a location (`logout.ts:40`) is quiet mono `--text-3` on the right, underlined in `--accent-line` only on hover. A folded row says how many items it hides. At the top level a tree sits in a hairline box; inside a card it has none.
  - **Timelines** are a hairline rail with a 9 px dot per item in the tone's hue (grey without one), the `when` in mono on the left; items after the running one get a hollow dot.
  - **Meta** is quiet mono `--text-3` on the right of a title; **change** sits after a key number in the same tone; **progress** is a 4 px meter on `--fill`, grey unless toned.
  - **Bars** are 14 px grey bars (`--text-3` at 38 %), toned only when a tone means something, the number in mono after each bar. **Images** sit in an 8 px frame with a hairline and open in the Files panel.
  - **Code** excerpts use the transcript's highlighting on `--sunken`, line numbers from the file, marked lines tinted with `--text` at 9 %, diff lines in the diff tints, and a header with the file name that opens it at the line. The Files viewer marks a line opened from a visual in the accent tint.
  - **Steps** show the whole picture with the parts of later steps at 40 % (the arrow into a part goes with it), and under it a `--sunken` foot with one caption at a time (all captions share one cell, so the block keeps its height), 16 px dots in `--fill-2` that turn `--accent-line` up to the current step, `n of m` in mono `--text-3`, **Show all** as an accent text button, and **Back** / **Next** as small secondary buttons (`Start over` on the last step). ← and → step while focus is inside. Show all un-ghosts everything and lists the captions numbered.
  - **Linked** parts light up together on hover and focus, within their block: a card or tile gets an accent wash (9 % into `--raised`) and an `--accent-line` hairline; a line without a box (an item in a card, a tree row, a timeline item) an accent wash at 14 % that reaches 4 px past its edges without moving anything; a code line the accent at 20 %. Named parts are keyboard stops (focus ring as usual). Code lines are found by the pointer's position, so their text stays selectable.

### Plain HTML on pages

A page reads well without classes (`kit/page.css`); layout is the page's own. There are no page-only component classes: a style worth keeping is a visual component, shared with replies.

- **Lede:** the paragraph right after the `h1` is 18 px / 1.5, at most 58 characters wide. Not in an HTML figure in a reply.
- **Tables:** hairline under each row, no outer box, the first column on the text's edge. Column headers 13 px 500 `--text-2`; row headers quieter still (13.5 px 400). `<ins>` is added text on the diff-add tint without an underline; `<del>` is struck through in `--text-3`.
- **`dl`** is for short attributes only: labels in a `--text-2` column, values beside them. Anything with an argument is a claim with its evidence (Card rows).
- **Lists:** 22 px indent, `--text-3` markers, 4 px between the items of a list without a class.
- **Quotes** are set in 24 px in `--text-2`, with no bar down the side; **figure captions** are 13.5 px `--text-3`.

### Mermaid diagrams

Mermaid fences in replies and Files panel Markdown use Soft cards. Rectangular nodes sit on `--raised` with rounded corners and hairlines. Subgraphs and composite states sit on softer panels. Quiet connectors with small arrowheads and secondary labels leave the nodes easy to scan. Sequence participants use the transcript’s title weight, with lighter lifelines behind the messages. Decision shapes, line patterns, notes and relationship marks keep their Mermaid meaning. Gantt task colours mark task states, and pie and xychart series use the repo identity hues. Agents colour nodes only through classes from `ui/src/mermaidConfig.ts` (`MERMAID_CLASSES`): `ok`, `bad`, `warn` and `accent` with the tones' meanings, and `hue0` to `hue5` for identity, each a tinted fill with a matching border in both themes. Hand-set `style`, `classDef` and `linkStyle` are flagged by the page check.

Diagrams sit directly in the reading column and scroll sideways when needed. **Source** opens the code, which also appears when drawing fails. `ui/src/Mermaid.tsx` loads Mermaid on first use and redraws on theme changes. The shared config in `ui/src/mermaidConfig.ts` uses strict mode, app tokens and Mermaid’s SVG classes. See the upgrade notes in [the style mockup](mockups/mermaid-styles.html).

The header has a **Page** chip beside the folder chip once the agent has shown a page (`show_page`). It opens the agent's latest page in the Page panel and closes it again, like the folder chip does for Files; it shows the accent wash while the panel is open and only its icon in narrow panes. The Page panel's bar sits on the canvas like the page, with no line under it: the page's name in secondary text, the version (`v2`, only when there are versions), a **Comment** button that takes the accent wash while comment mode is on (the only mode cue), a ⋯ menu with Reload, Open in a browser tab and Save as HTML, and Close. On pages, `<pre class="mermaid">` draws in the same Soft cards style. The Page panel shows a quiet text placeholder while the app draws and shows the error alongside the source if drawing fails. Wide diagrams scroll within the page column. Browser tabs and exported copies switch between the light and dark SVGs with the reader's colour scheme.

## 5a. Permission requests

When auto mode can't decide on a tool call, the turn pauses and a **permission block** appears at the end of the transcript, built like a question set (raised surface, hairline, plan head and foot): the SDK's sentence as the title (`Perm test wants to use Bash` when it gives none) with `Waiting for you · 29s` in amber, the call as a step line (icon, label, detail), its input as the step body (command, diff or path, capped in height), and the reason in `--text-2`. The foot says `Auto mode couldn't decide on this. The agent waits until you answer.` with **Deny…**, **Allow for this session** (only when offered) and **Allow** (primary). Deny opens a note field (Enter denies, Esc goes back). The first waiting block takes the focus on Allow, or on Deny when the SDK asks for that. The status line above the composer turns amber with a dot instead of the spinner: `Waiting for permission: Bash: Print hello · 29s`; Esc still interrupts, which cancels the request. Once answered, the block goes away and the tool's step line in the work log says `allowed by you`, `allowed for this session`, `denied by you` or `permission cancelled`.

## 6. Header, composer and overview

**Header (two lines).** Line one: the breadcrumb as the title (`[TS] test2 / [RS] restaurant-summary`; the parent part is a link and `Alt+←` goes there), then on the right the repo as a mono chip (`restaurant`, full path on hover; a click toggles the Files panel and it shows the accent wash while open; **Copy folder path** is in the `⋯` menu), cost, a context ring with the percentage (amber from 70 %, coral from 85 %), and the `⋯` menu. Line two: the status as a sentence (`Running Bash · 1m 12s`, `Idle · replied 4 min ago`).

**Desktop alerts** (`ui/src/desktopNotify.ts`; named so they aren't confused with a chat's paused *expert notifications*, which are manager messages). System notifications (the Web Notifications API), only while the window is hidden or unfocused: a turn ends (with the reply's first line, or `Failed: …`; not for interrupts or stops), or something needs you (a permission request, a waiting track plan or version, an open question set). Title: the agent's name; a click focuses the window and opens the agent. Each thing alerts once; the snapshot and the plans and requests that follow it don't alert. Settings are per browser (`localStorage`): the sidebar's bell (`Bell`, or `BellOff` while the browser doesn't allow them) opens a popover in the model popover's style with the defaults **Chats** (on) and **Experts** (off), a `--waiting` line when the browser blocks them or hasn't been asked (with an **Allow alerts** link), and a note. The header's `⋯` menu has **Turn on / off desktop alerts** per agent, which overrides the default (experts have their own, not their chat's). The browser is asked for permission on a click that turns one on, never on load.

**Composer.** A floating `--raised` surface with a 14 px radius and a shadow, two lines tall by default and growing to 40 % of the height. Every text field continues markdown lists (`listInput.ts`) on its newline key (Shift+Enter where Enter sends, so Enter always sends): a new line after `- item` starts with `- `, after `1. item` with `2. ` (the items after it are renumbered), and a new line on an empty item ends the list (a nested one moves out a level first). Tab and Shift+Tab indent and outdent the item at the caret, or every item in a selection (children move with their parent, siblings together); ordered lists renumber per level, a new level from 1. Off a list, Tab moves the focus as usual; the `/` and `@` menus take Tab first. Edits go through the browser's editing, so Ctrl+Z undoes each one in one step. The markers stay plain text.
- Footer row inside it: a hint on the left only when it says something (`Enter queues it for after this turn`, or that Enter never sends a plan's checkboxes), buttons on the right: a round inverted send button (↑), and while running a stop button (■) next to it; the send button then reads as **Queue**.
- While running, a status line sits just above the composer: a rotating arc, `Running Bash: Count tracked files · 12s` with a soft shimmer, and `Esc to interrupt` on the right.
- **Skills.** Typing `/` as the first character opens a list above the composer (a `--raised` menu): `/name` in mono with its argument hint in `--text-3`, then the description in `--text-2` on one line. Prefix matches first. ↑/↓ move the `--fill` row, Tab or Enter fill in `/name `, Esc closes it.
- **Images.** Paste, drop (the composer gets an `--accent-line` ring while files are over it) or the image button at the start of the footer. Thumbnails (64 px, 8 px radius) sit above the text with a dark round remove button. Large images are scaled to 1568 px and re-encoded in the browser. Sent images show as 140 px tall thumbnails above the message's text box; a click opens them full size on a dark overlay (click or Esc closes). A queued message with images says `· 2 images` in `--text-3`.
- **Dictation.** A mic button after the image button (only where the browser has speech recognition: Chrome and Edge, not Firefox). It recognises English (`en-US`, fixed in `ui/src/dictation.ts`) whatever the Windows language is; the browser's speech service does the work and needs the internet. While listening the button takes the `--accent-soft` wash and the hint says `Listening in English · click the mic to stop`. Each finished phrase goes in at the caret with a space after it. Sending stops listening.
- Queued messages stack directly above the composer as a compact list (`Queued · 2`), one line each, with the sender, the text and a remove button on hover. Later: drag to reorder and "send now".
- While a chat's expert notifications are paused (⋯ menu), a line sits at the top of the composer: `Expert notifications paused` in `--waiting`, the held count in `--text-3`, and a **Resume** link button. Held notifications don't appear in the queue list.

**Overview (no agent selected).**
- A summary row of four numbers that act as filters: Running, Needs you, Queued, Spend today.
- One section per orchestrator: its name, status and last activity, then its experts as a compact table (mark, name, repo, status sentence, last reply preview, time).
- A "Recent replies" list across all agents on the right (on wide screens).

## 6a. Files

A view of the agent's folder and its repository, so you can see what an expert touched and handle the git work without leaving the manager. The file viewer does not edit ordinary files; git actions and conflict resolution may write. Plans and API: `docs/files-plan.md`, `docs/git-plan.md`.

- **Where:** a panel on the right of each pane, opened by the folder chip or `Ctrl+B` in the focused pane. It recedes like the sidebar and resizes from its left edge (double-click resets). Open state and widths are per pane, per browser.
- **Top:** a segmented `Files | Changes · n | Log` in a repository, or just Files outside git, plus refresh and close. Files has a filter field (`Ctrl+P` in the panel); matches are flat rows with the folder shown quietly.
- **Tree:** compact rows with monochrome file icons; no per-language colours. Git letters on the right in quiet mono (`M A D R U C`), a folded folder's changed-file count quieter still. Git-ignored entries come last and dimmed; deleted files are struck through. A file the agent edits in the running turn gets the running state colour. A second root (an expert's orchestrator folder) is a bold row marked `shared folder`. Arrow keys move, → opens and ← closes a folder. Selection uses the accent wash.
- **Viewer:** opening a file widens the panel and keeps the tree beside it. A back button, path crumbs and copy path sit above the file; the bar offers `File | Changes` when git has changes and `Preview | Source` for Markdown. Code has a sticky line-number gutter and the transcript's highlighting; Markdown renders as prose, images fit, and binary files show a short description. Diffs show old and new line numbers beneath a quiet hunk header.
- **Diffs** (`ui/src/DiffView.tsx`, `docs/git-plan.md` §4): the bar has `File | Changes`, or `File | Changes | Staged` for a partly staged file. A partly staged file opens on its unstaged side; the bar switches sides. The browser remembers Unified or Split, and Split falls back to Unified when the viewer is too narrow. The bar names the side, shows the hunk position with previous and next controls (`Alt+↑` / `Alt+↓`), and has **Ignore whitespace** and **Show whole file** in a menu. It wraps when narrow.
  - The hunk header stays put when lines scroll sideways. Gutter chevrons add context from the new side; quiet text buttons **Discard** and **Stage**, or **Unstage** on staged diffs, explain disabled states. Ignore whitespace disables patch actions. Discard asks on a raised strip under the header.
  - Changed words in a paired line get a stronger tint of the line's own diff colour (`--diff-add-word`, `--diff-del-word`).
  - Clicking a change's line numbers selects it (Shift+click a range). Selected lines get an `--accent-soft` wash over their diff tint and accent numbers, and a floating `--raised` bar with a shadow at the bottom of the view offers `Discard 3 lines…` (in `--failed`, asking in place), **Stage 3 lines** (primary) or **Unstage 3 lines**, and a clear button.
  - Split view puts removed lines on the left and added on the right, with filler in a faint `--sunken` on the shorter side, and wraps long lines.
  - Binary files are one line, `Binary file changed · 2.4 KB → 2.5 MB`, with **Stage file** or **Unstage file**. Failed actions show on a result line above the diff.
- **Changes** (`ui/src/Changes.tsx`, `docs/git-plan.md` §3): a branch row in mono `--text-2` with its icon, name, `↓n ↑n` (zero counts hidden), and one **Sync** button; without an upstream it reads **Publish** and asks for a remote when needed. Its `⌄` menu offers Push, Pull and Fetch. Busy actions show their verb and Cancel. The counts' tooltip gives fetch age; opening Changes fetches when older than five minutes. Then the groups Conflicts, Staged, Changes and a folded `Outside this folder · n`, each headed `Name · n` in the sidebar's group style with its actions on hover (`−` unstage all; `↶` discard all, `+` stage all and `⋯`). Rows are the tree's rows: the letter (a conflict's in `--waiting`), the name, its folder in `--text-3` and `+n −n`; on hover or focus the counts give way to the row's icon buttons (discard, stage or unstage, open the file). ↑/↓ move, Enter opens the diff, Space stages or unstages; discard has no key. Discard asks on a raised strip under the row or header, in the rewind strip's pattern, with the confirming button in `--failed` text. Empty: `No changes. Working tree clean.`
- **Log** (`ui/src/Log.tsx`, `docs/git-plan.md` §7): the scope toggle and subject, author or hash filter sit above compact commit rows. The SVG graph uses neutral hairlines and dots, with a stronger first-parent line and a hollow HEAD ring. Refs are quiet mono icon and text before the subject; author, relative time and `↑`/`↓` sit on the right. A row opens commit details in the viewer; its actions copy the hash, create a branch or undo an eligible top commit. Details show message, metadata, parent links and file rows; file diffs reuse `DiffView` and merge diffs say `against first parent`. No ref pills or lane colours.
- **Branches** (`ui/src/BranchPopover.tsx`, `docs/git-plan.md` §6): the branch name opens a raised popover with a filter/create field, **Update from the default branch** first when available, current and other local branches with quiet `↓↑` counts, then a folded Remote group. A row's `⋯` offers Switch, Merge, Rebase (disabled when it would rewrite pushed commits), Compare with current, and local Delete. Delete asks in place, then asks again when Git says the branch is unmerged. Create takes the current branch or detached HEAD by default; `⋯` picks another start point. Compare opens the Log on the commit range. The popover stays within the viewport.
- **Operation banner** (`docs/git-plan.md` §3): a waiting line under the branch row names the operation, branches and conflict count, with Abort and Continue. Continue waits until conflicts are staged; for a merge it opens Git's prepared message in the commit box. Operations found only in Git's state are called “outside Centurion (agent or terminal)”. A retained stash-pop conflict appears in Conflicts without a banner.
- **Conflicts** (`ui/src/ConflictViewer.tsx`, `docs/git-plan.md` §8a): a conflict row's `⋯` offers named whole-file takes and Open; delete/modify offers Keep and Delete. Its group menu offers **Resolve all simple ones** and **Ask the agent**. The viewer shows untouched merged text around separate blocks. Each has a small `--waiting` heading (`Conflict n of m`), named sides stacked in mono, a Base toggle and quiet text actions for either side, both orders and Edit. A chosen block collapses to its result with Change. The bar counts blocks left and offers Mark resolved only at zero. Ask the agent in the group and operation banner fills the composer without sending. Conflict side labels always use branch or commit names with “yours” and “incoming”; the UI never uses Git's stage-side jargon.
- **Three-pane resolver** (`ui/src/ThreePaneResolver.tsx`, `docs/git-plan.md` §8b): **Open in resolver** from the Conflicts row or inline viewer fills a wide pane; narrow panes and binary or delete/modify conflicts use the inline viewer. Named yours and incoming columns flank the editable result and share one vertical scroll area. Changed regions use diff tints and word highlights. Non-conflicting changes start applied with Ignore/Restore. Conflict gutters take either side; the result also offers both orders and per-block Edit. Base reveals the ancestor inside changed result blocks. The bar shows conflicts left, next/previous (`Alt+↓` / `Alt+↑`), Revert and Apply. Apply stages the file and moves to the next conflict or the list; Esc returns to the Files panel.
- **Commit box**, pinned under the lists behind a hairline: a 2-to-8-line field with list continuation, a placeholder that says what a commit takes, the first line's length in `--text-3` from 50 characters, an **Amend** checkbox (disabled with the reason), and a primary split button `Commit | ⌄` with Commit and Push / Commit and Sync. `Ctrl+Enter` commits; `Ctrl+Shift+Enter` commits and pushes. Disabled buttons say why in their tooltip. Committing with nothing staged asks on a strip (`Nothing is staged. Commit all 5 changes?`, with **Always**). Below it the result line in `--text-3` (`Committed 3f2a1c9 · Undo · Details`), errors in `--failed`; Details opens the git commands and their output in mono on a `--raised` box.
- **Narrow panes:** the panel covers the transcript, and the viewer replaces the tree (back returns).
- **Links:** file paths in Read, Edit and Write step bodies are quiet links (`--text-3`, accent and underline on hover) that open the file, or for edits its diff, in that pane's panel.

## 6b. Scheduled tasks

The sidebar has a **Scheduled** group below chats. Task rows use a sunken clock mark and a second line for the next run or a state. Run chats appear under their task and can be collapsed with the chevron, which then adds the run count and a roll-up of running, failed and new runs to the task's second line; older archived runs remain in the task's history. Pending missed runs and failed tasks also appear in Needs you.

A task opens in either pane. Its header names the task and next run, followed by Run now, Pause or Resume, Edit and Delete. The body shows the schedule, target, policies, prompt and newest-first history. History rows use hairlines and the existing state colours. A proposed task renders as a raised decision block in the transcript with Activate and Edit; activation sends no chat message.

The create and edit form (`ui/src/ScheduleForm.tsx`) is a scrolling column of four sections, **What**, **Where**, **When** and **Options**, each a title and one quiet line on the left and a `--raised` card with a hairline on the right (stacked on narrow screens). **What** has the name and a prompt box that looks like the composer's and uses its `/` skill and `@` file menus. **Where** is a segmented `New chat each run | Existing agent`: a new chat takes a typed folder with the recent-folders list of the New chat form, a model select and an effort segmented control (only the levels the model supports); an existing agent is a select. **When** is a segmented preset (Hourly, Daily, Weekdays, Weekly, Once, Manual, Custom cron) with the fields for that preset (weekday toggle chips, time, date and time, cron), and a `--sunken` **Next runs** band that previews the next times and shows the server's error inline in `--failed`. **Options** are radio rows with a one-line explanation each (missed runs, permission policy) and, for new-chat targets only, the number of runs to keep. Required fields (name, prompt, folder, agent, date, days, cron) are checked inline after the first Create or Save, with the first one focused. A pinned footer bar holds **Create**, **Create paused** and Cancel (or **Save** and Cancel when editing), primary in the accent; at narrow widths the buttons stack full width. The task page stacks and its history rows put the time above the outcome.

## 7. Model and effort

**Cache tag.** Right of the context ring, a mono tag shows how long the prompt cache stays warm: `cache 42m` in `--text-2`, `cache 0:42` in `--waiting` for the last minute, `cache cold` in `--text-3`. Hidden while a turn runs and before the first turn; narrow headers drop the word `cache`. It is an estimate (start of the last request plus the TTL the API reported), and the tooltip says so.

**Keep-warm.** The cache tag is a quiet button (no fill until hover) that opens a popover in the model popover's style: how long the cache stays warm and its TTL (`5 minute cache` / `1 hour cache`), a segmented **Keep warm after each turn** (`Off | 15 min | 30 min | 45 min` on a 5 minute cache, `Off | 2 h | 4 h | 8 h` on a 1 hour cache), for chats a checkbox **While its experts work**, a status sentence (next ping and until when, or why it stopped, pings and their cost since the last turn, what the last ping read) and a `--text-3` note on what a ping costs against a cold cache. While keep-warm is on, the tag ends in ` · warm` in `--accent-text` (a setting the user turned on); narrow headers drop the word and tint the countdown instead, unless it is amber or cold.

**Seeing it.** The header has a chip before the repo chip: `Sonnet 5.5 ▂▄▆ medium ⌄`. Five bars of rising height, filled up to the level (low = 1 … max = 5), show the effort at a glance; the word says it (`default` when none is set). The bars stay neutral: colour is for state. A model without effort levels shows only its name. On narrow screens the chip shows only the model name, and the repo chip only its icon. Delegations, the round tracker and the track plan show the same `model · effort` in mono, with the values the expert actually runs on (inherited ones included). A switch shows in the transcript as an event line, `Model switched to Haiku 5.5`, where the next turn starts (Claude Code writes it into the session as command output).

**Switching it.** Clicking the chip opens a popover:
- **Model**: the aliases from `supportedModels()` (Default, Opus, Sonnet, Fable, Haiku), each with its description from the SDK as the hint, the current one checked on a `--sunken` row. Dated model ids fold under **Other versions**. Picking applies at once.
- **Effort**: a segmented control with only the levels the chosen model supports (`supportedEffortLevels`), so impossible combinations can't be picked. Switching to a model that can't run the current effort drops it back to the default.
- A note: changes apply from the next turn. While a turn runs, the note says which model the running turn finishes on.

**Backend.** Both change mid-session without a restart: `q.setModel(model)` and `q.applyFlagSettings({ effortLevel })` on the live query, applied just before the next message is delivered, so a running turn finishes as it started. The record keeps `model` and `effort` (null = default), so a resumed process (after `idleMinutes` or a restart) gets them as `query()` options, and `activeModel` / `activeEffort` with what the process reports (init message and main-loop assistant messages; effort only when Claude Code reports it). `POST /api/agents/:id/model` takes `{ model?, effort? }`; `GET /api/models` returns the cached `supportedModels()` list.

**Experts inherit.** `model` and `effort` on `create_expert` (and on a track) are optional, and about 90 % of the time they should be left out: an expert then runs on its track's values, else on its orchestrator's current model and effort (copied when the expert is created). There is deliberately no separate expert default in the config. The orchestrator prompt says to set them only when a track clearly needs something else, such as Haiku for a log scan or Opus for a hard design question.

## 8. Track plans

The core flow: you give the orchestrator a problem or a story. It uses what the central repo knows to form first ideas, then proposes **tracks** for a round: an expert in repo A to research one thing, another in repo B in parallel, an expert in the central folder to go through production logs, maybe a subagent of its own. Today that is a text list you answer in prose. A track plan makes it an object you can approve, trim, or answer in the chat.

**How the orchestrator proposes.** A new orchestrator tool, `propose_tracks`:

```ts
propose_tracks({
  round: 1,
  title: 'Find why users bounce back to the cart',
  tracks: [{
    id: 't1',
    title: "Diff session and cart-token handling in Tuesday's release",
    target: { kind: 'new_expert', folder: 'C:/…/foundation', name: 'foundation-sessions' }
          | { kind: 'existing_expert', expertId: 'web-checkout-…' }
          | { kind: 'subagent' },   // runs inside the orchestrator
    summary: 'Looks for changes to token lifetime, cookie flags …',  // for the user, one or two sentences
    model: 'claude-sonnet-5-5', effort: 'high',   // optional
  }],
  later: [   // optional: how the orchestrator expects the next rounds to go, for information only
    { round: 2, title: 'Fix the token check', tracks: [{ title: 'Fix the token check', summary: '…' }, …] },
  ],
})
```

The summary is only for you to decide on. The expert's real instructions are the handoff prompt the orchestrator writes after you say go, so there is nothing to edit in the plan itself. The tool stores the plan in state and returns at once; the orchestrator's prompt tells it to end the turn and wait. The orchestrator gets **Needs you · Plan ready**. Calling `propose_tracks` again for the same round makes a new version (`v2`) that replaces the previous one.

**What you see** (canvas: *Track plan waiting for approval*). In the transcript, after the orchestrator's short reasoning, the plan is one object on `--raised` with a soft shadow, because it is the decision point:
- Header: a `Round 1 · v2` tag, the title, and `Waiting for you` in amber.
- One row per track, read-only apart from its checkbox: the number, the title, one mono line with the target, folder, model and effort (`New expert · foundation · Sonnet 5.5 · high`, `web-checkout (existing) · shop-web · …`, `Subagent of checkout-dropoff`), and the summary. In a new version, tracks that changed say `changed in v2`. Unchecked tracks are dimmed and struck through.
- **Later rounds**, when the orchestrator outlines them, are one folded row below the tracks on a `--sunken` band: `Then · 2 later rounds`, the round titles in one truncated line, and `for information`. Expanded, it lists each later round with its track titles and summaries, without checkboxes: they can't be started from here. When round 1 is done, the orchestrator proposes round 2 as a real plan, which may differ from the outline.
- Footer: `3 of 4 tracks, in parallel. Start sends only the checked tracks.` and one button, **Start 3 tracks**.

**Everything else goes through the normal composer.** There is no separate feedback field: you answer the orchestrator's questions, add context or ask for a different split in the chat, and it answers with a new version of the plan. Placeholder: "Answer, add context, or ask for a different plan".

**Old versions fold away.** When v2 arrives, v1 collapses to one line in the transcript (`Round 1 · v1 · Find why users bounce back to the cart · 4 tracks · Replaced by v2`), which opens on click. Only the current version takes space.

**Start and the chat never mix**, so the orchestrator never gets two contradicting instructions:
- **Start** sends one message with only the checkbox state: the track ids to start and the ones you skipped. It never takes text from the composer.
- **Enter** in the composer sends only what you typed, never the checkboxes. "Only start track 1, and tell it Safari is the priority" is a normal chat message, and the orchestrator acts on it. The composer hint says so: "Enter sends just your message, never the checkboxes."
- There is no keyboard shortcut for Start, so a mistyped key can't fire it.

Either way, the orchestrator writes the handoff prompts and calls `create_expert` / `message_expert` as today, passing the `track_id`, so the manager can tie each expert to its track. Subagent tracks it runs itself. The tracker shows the tracks that were **actually started** (from those `track_id`s), not the checkbox state, so it is right whichever way you started them. A plan started from the chat (no Start) shows its other tracks as `Not started`. Once a round is started, `propose_tracks` for that round is refused; the next round gets the next number.

**After Start** (canvas: *Track plan after Start*). The same object becomes the round's tracker, filling in as the orchestrator starts each track: a thin progress bar with one segment per track, and one row per track with the expert's mark, name, folder, model, live status and the first line of its reply. Skipped tracks stay as one muted line. By default the orchestrator gets **one combined notification when every track of the round has replied**, which fits "collect, then plan round 2"; a toggle switches to a notification per reply. The manager holds the track replies back and releases them once every started track has replied and either every chosen track was started or the orchestrator is idle (so a track it decided not to start doesn't block the round). Round 2 appears as a new plan further down.

**Backend needs.** The `propose_tracks` tool and a `plans` list in state (per orchestrator: rounds, versions, tracks, status), an optional `track_id` on `create_expert` and `message_expert`, `POST /api/plans/:id/start` (only the checked and skipped track ids, delivered as a normal message to the orchestrator), a `plan` SSE event, and round-level notification grouping in `manager.ts`. The `orchestrate` skill (`.claude/skills/orchestrate/SKILL.md`) describes when to propose tracks, that it must wait after proposing, and that it should propose a new version when the user asks for changes.

## 9. Questions

While researching, experts hit questions they can't settle on their own. They report them to the orchestrator together with what they found, each marked as one of two kinds:
- **Cross-repo**: needs information from another repository.
- **Human**: needs a decision, and answering it alone would mean making an assumption.

The orchestrator answers what it already knows or can deduce from the central repo, sends cross-repo questions to an expert in the right repo, and asks you the rest. You answer those with clicks in one place instead of writing "for 1 I'd do this, for 2 that" in the chat.

**How the orchestrator asks.** A new orchestrator tool, `ask_user`:

```ts
ask_user({
  title: 'Questions from round 1',
  questions: [{                    // for the user
    id: 'q2', from: 'foundation-sessions-…',   // the expert who raised it, if any
    question: 'Which SameSite value should the cart cookie get?',
    context: 'Lax fixes Safari but … The October security review asked for Strict.',
    kind: 'single' | 'multi' | 'text',
    options: [{ label: 'Lax for the cart cookie only', detail: 'Fixes the redirect …', suggested: true }, …],
  }],
  resolved: [{ question: '…', answer: '…', source: 'notes/releases' }],      // answered by the orchestrator
  routed:   [{ question: '…', expertId: 'api-contracts-…' }],                // sent to another repo
})
```

Like `propose_tracks`, it stores the set and returns at once, and the orchestrator ends its turn. The orchestrator shows **Needs you · 3 questions for you**. For `routed` questions it also calls `message_expert` with the `question_id`; the expert's reply to that message becomes the question's answer.

**What you see** (canvas: *Questions for you*). A question set is one object on `--raised`, with every question visible in one list:
- Header: the title, `1 of 3 answered` and a segmented progress bar, one segment per question for you.
- **For you**, in order. Each question uses the same Ask control as replies and pages, with the asking expert's mark and the question's context when supplied. Text-only questions open directly to a multiline field. Answered questions use the shared folded line with **Change**.
- **Answered by the orchestrator** and **Sent to another repo**: two folded groups on a `--sunken` band below, so you can see every question without them competing with yours. Each answered one shows the answer and where it came from (`from notes/releases`, `you said so at 10:29`) with **Correct**, which opens it as a question for you. A routed question shows the expert, its repo and live status, then its answer when it replies.
- Footer: `2 of 3 ready. Unanswered questions stay open here.`, the keyboard hint (`1`–`9` picks when a choice control has focus), and **Send 2 answers**.

**Sending.** Ready answers, corrections, page notes and `about:` topics appear as one summary chip in the composer's footer, after the attach and mic icons (`2 answers · 1 note · 1 topic`). It replaces the footer hint and adds no row. Click it to list each part (a question set or page title with its counts, or a topic) with **Show** or **Open** and a ×; the chip's own × leaves everything out. Esc or a click outside closes the list. Picking an answer keeps focus at the question. Enter or the send arrow sends the typed message, `about:` lines, page input and question-set answers as one message, alone when the draft is empty. The **Send N answers** button in an `ask_user` block sends that set on its own.

A composer send sets aside open sets whose answers it did not include. Tool-based sets fold to one line with a speech-bubble icon (`Pick a colour · answered in the chat`), stop counting as Needs you, and open on click. A partially answered set stays open and the sidebar shows the remaining count. Unsent picks are kept per browser tab across agent switches and reloads. **Change** reopens an answered question. A new pick or edited text appears in the chip as `1 changed`. Once every question is answered, the set can fold to one line (`Questions from round 1 · 3 by you, 2 by checkout-dropoff, 1 by api-contracts`). The orchestrator passes the answers on to the experts that asked.

**Inline questions.** In a chat reply, each `Ask` stays beside the paragraph or visual it belongs to. Choices stack as raised rows with a letter, a radio button or checkbox, and a short explanation or small visual when supplied. Cards inside a choice draw as bare rows (icon, title, a line under it), never as tiles: the choice is already the box, so an option with its reasons appears once. An element can also be an option itself (`choice="key"` in markup, `data-choice="ask:key"` on a page): it gets the option's letter on a small tab at its top edge (with Recommended), a hairline outline on hover and an accent outline when picked, and the Ask draws no row for it until it is picked, then one line for the remark. With every option shown that way, the Ask says "Pick one of the options marked A–C." above Other. **Recommended** marks a suggestion and the accent wash marks a selection. A second click or Space clears a selected radio. **Other** opens a text field, and **Add a remark** opens a field under a selected choice. Ready answers send through the composer. A turn with two or more Asks shows a quiet answered count in its footer and links to unanswered questions. Each sent answer folds to a line with a check, the question, and a summary of the choices, Other text, and remarks. Click **Change** to reopen it. An unanswered question in a set-aside reply folds to the same line with a chat icon, **Answered in the chat**, and **Answer here**.

**Page questions.** An `Ask` inside `<c-visual>` uses the same selection controls. `<c-contents>` links to each question and shows Open, Answered or Settled. A settled question shows its answer on a quiet line. In the panel, notes and answers count in the composer's summary chip and send through Enter. Sent Asks fold to the shared line with **Change**. An exported page starts with the saved choices and keeps them editable with a **Copy answers** bar.

**Card chips.** Click an unlinked Card or Item in a reply to add a removable `about: <title>` chip to that agent's composer. They count as topics in the composer's summary chip, and Enter includes them as context.

**Backend and prompts.** The Manager stores sets, questions, answers and status per agent. `ask_user` and checked chat replies create sets. `POST /api/questions/:id/answer` sends one set on its own and `POST /api/agents/:id/messages` accepts a batch of sets with a composer send. The `questions` SSE event updates the UI. A routed question takes its answer from the expert's reply. `prompts/expert.md` asks experts to end their findings with their open questions, each marked `cross-repo` or `human`, with what they would assume. The `orchestrate` skill (`.claude/skills/orchestrate/SKILL.md`) describes the triage: answer what it can (and say where from), route cross-repo questions, ask the user the rest with options when there are clear choices, and suggest one when it has a preference.

## 10. Accessibility and quality bar

- Text contrast ≥ 4.5:1 in both themes, including `--text-3`. Status always has a word or shape besides its colour.
- Every interactive thing is a real `<button>` or `<a>`; tree navigation with arrow keys; visible focus ring.
- Check light, dark, and 375 px width for every change (as `CLAUDE.md` already says).
- `prefers-reduced-motion` turns off the arc rotation and shimmer (the arc becomes a static ring).

## 11. Implementation plan

Each step is shippable on its own and gets its own commit. Check every step in the browser against a test manager, in light, dark and a narrow width, and compare it with the canvas. Mark a step done here when it lands.

Status: steps 1–8 done, plus a colour pass after step 8 (aqua accent for actions, repo hues on expert marks, wider dark surface steps).

1. **Foundations.** *(done)* New tokens in `styles.css` (both themes), Plex fonts, Lucide icons, button / input / menu restyle. Drop the activity bar.
2. **Sidebar and header.** *(done)* Agent marks with status, two-line rows with the folder name, Needs you group, footer counts, search field (opens a basic switcher), the two-line header with repo chip and context ring.
3. **Composer.** *(done)* Floating composer, live status line, queue list.
4. **Transcript.** *(done)* Message blocks with speaker lines, prose typography, work-log grouping (`timeline.ts` groups consecutive tool items), turn footers, event lines.
5. **Delegations.** *(done)* The delegation object, folding notifications and `get_expert_output` into it (client-side, matched by expert id and order).
6. **Model and effort.** *(done)* The header chip and popover, the endpoint, `model` / `effort` on `create_expert`, experts inheriting their orchestrator's.
7. **Track plans.** *(done)* `propose_tracks`, plan state and endpoints, the plan object and its tracker, round notifications, the orchestrator prompt.
8. **Questions.** *(done)* `ask_user`, question state and endpoint, the question set, routing cross-repo questions, the expert and orchestrator prompts.
9. **Overview.** The no-selection home.

Backend needs: none for steps 1–5. Turn footers need per-turn duration and cost on each reply in `replies` (the cost is already computed per turn in `AgentRuntime`; duration is `result.duration_ms`). Steps 6 to 8 need the backend work described in their sections. "Spend today" in the overview needs cost per day, which can wait.
