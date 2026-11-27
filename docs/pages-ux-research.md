# Pages: UX principles for explaining and sparring

A companion to `docs/pages-research.md`. That note covers what other tools do and the proposal; this one collects the research on **how people read, understand and decide**, and what it means for a page an agent writes beside the chat. Each section ends with what it means for Centurion: whether the current direction holds (**holds**), needs adjusting (**adjust**), or is missing (**new**). Section 9 turns it into a checklist for reviewing the sample pages, which is the next step.

The question behind it: will the user (1) start reading, (2) understand without reading everything, (3) keep going past the first part, and (4) push back, so the page is sparring and not just a report?

## 1. People read the headings, so the headings must say the point

- **Layer-cake scanning is the best way people scan**, and it only happens when headings stand out and describe what's under them ([NN/g, text-scanning patterns](https://www.nngroup.com/articles/text-scanning-patterns-eyetracking/), [layer-cake](https://www.nngroup.com/articles/layer-cake-pattern-scanning/)). The eye jumps from heading to heading and dips into a block only when the heading promises something. Without clear headings people fall back to the F-pattern and miss the right half and the bottom.
- **Sentence headings beat topic headings.** In Alley's teaching studies, slides with a full-sentence claim as the headline and visual evidence below (*assertion-evidence*) gave better comprehension of complex material, fewer misconceptions, lower perceived load and better delayed recall than topic headlines with bullets ([Garner & Alley 2013](https://www.ijee.ie/articles/Vol29-6/23_ijee2791ns.pdf), [ASEE 2011](https://peer.asee.org/assertion-evidence-slides-appear-to-lead-to-better-comprehension-and-recall-of-more-complex-concepts.pdf)). Changing only the headline to a sentence moved scores from 69 % to 79 % ([WashU summary](https://ctl.wustl.edu/in-powerpoint-its-the-headline-that-makes-the-difference/)). The studies come mostly from one group, but they match the scanning research.

**For Centurion (adjust):** the budget says "the first words of every block carry its point". Make it stronger and checkable: **every section heading is a claim, not a topic.** "Cache pings cost 4 % of a turn" instead of "Costs". Read top to bottom, the headings alone should be the summary of the page. This is the cheapest change with the best evidence, and the density check can flag headings of one or two nouns.

## 2. Show the whole first, then the parts

- **"Overview first, zoom and filter, then details on demand"** (Shneiderman's information-seeking mantra) is the standard order for anything with structure, and Hohman et al. use it as the main tool for reducing load in interactive articles ([Distill 2020](https://distill.pub/2020/communicating-with-interactive-articles/)).
- **Information scent:** people continue when they can see that what's further down is worth it. A page that only shows its first section gives no reason to scroll.

**For Centurion (holds, adjust):** the first-screen rule (what it's about, what's asked) holds. Add: **the first screen also shows the shape of the rest**, a short index of the sections or questions with their state (open, answered), or a small map. `decision.html` already does this with its index. This is the main answer to "the user stops at the first part": they stop when they can't see where they are or how much is left.

## 3. Remove what doesn't carry the explanation

Mayer's multimedia principles are the best-tested guidance on explaining with words and pictures. The ones with the strongest evidence ([Mayer, research-based principles](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf), [Cambridge handbook](https://www.cambridge.org/core/product/identifier/9781139547369%23C03520-12-1/type/BOOK_PART)):

| Principle | Says | Evidence | Page rule it supports |
|---|---|---|---|
| **Coherence** | Leave out interesting but irrelevant words, pictures and decoration | 23 of 23 tests, median d = 0.86 | No decoration; no recap boxes; no stat tiles that aren't the point |
| **Spatial contiguity** | Put words next to the part of the picture they explain | 9 of 9 tests, d ≈ 0.8 | Labels on the diagram, not in a legend; notes next to the code line (`<c-linked>`, `<c-code mark>`) |
| **Signaling** | Cue what matters: headings, highlights, arrows | d ≈ 0.4 to 0.7 | One highlight per picture; headings as claims (section 1) |
| **Segmenting** | Let the learner set the pace through a complex process | consistently positive | Step-through for sequences |
| **Multimedia** | Words plus a picture beat words alone | strong | A picture where the content has a structure |
| **Redundancy** | Don't present the same words twice in two channels | weaker (d ≈ 0.1 to 0.7) | Don't repeat the page in the chat reply |

Two nuances:
- **A picture helps when it shows the mechanism, not when it decorates.** Embellished charts are remembered better ([Bateman et al. 2010](https://dl.acm.org/doi/10.1145/1753326.1753716)), but comprehension gains come from pictures that carry the relationships. This matches lesson 6.5 in `pages-research.md`: the custom flow sketch was liked because it *was* the explanation.
- **Split attention between chat and page is the one cost of the panel.** The user now reads two places. The chat reply should point at the page ("the two options are on the page; I lean B") and never restate it, which `show_page`'s return text already pushes.

**For Centurion (holds):** most of section 6.4 ("Not on a page") is the coherence principle, and the strongest evidence in this note backs it. Worth saying so in the guide, because an agent follows a rule better when it knows the reason.

## 4. Use space, not boxes, to group

- **Gestalt proximity is the cheapest grouping.** Things close together read as one group; a border (common region) also groups, but costs visual weight on every block, and a page of bordered blocks has no hierarchy left.
- **Boxed things get skipped.** People ignore elements that look like ads or side content ([NN/g, banner blindness](https://www.nngroup.com/articles/banner-blindness-old-and-new-findings/)). A tinted callout with a coloured edge is the shape of a sidebar ad or a notice, which is one reason the "important" box is often the least read.
- **Colour encodes categories; position and length encode amounts.** Cleveland and McGill's ranking puts position and length well above colour and area for reading quantities. Colour is for telling things apart (state, identity).

**For Centurion (holds):** no left-bordered cards, whitespace for grouping, colour only with meaning. The research backs the user's instinct about agent pages, so these rules stay.

## 5. Interactivity: most readers don't use it, so the still page must work

- **Interactive articles can raise engagement and recall** ([Hohman et al. 2020](https://distill.pub/2020/communicating-with-interactive-articles/)), mostly through prediction prompts, letting the reader set the pace, and details on demand.
- **But many readers never touch the controls.** NYT graphics editors moved to scroll-driven stories because readers didn't reach content behind tabs, buttons and sliders ([McKenna et al. 2017](https://users.cs.utah.edu/~miriah/publications/narrative-flow.pdf), citing the NYT). The often-quoted "85 % ignore interactives" is disputed ([vis4](https://vis4.net/blog/in-defense-of-interactive-graphics)), but the direction is accepted.
- **Stepping vs scrolling:** readers preferred both over a static page with no clear engagement difference between them ([McKenna et al. 2017](https://narrative-flow.github.io)); a slideshow beat a vertical scroll on comprehension, and **linking text to the visual** raised engagement and reduced confusion ([Zhi, Ottley & Metoyer 2019](https://par.nsf.gov/servlets/purl/10334145)).
- **Hidden content is missed.** Content in accordions may never be opened; never fold what the reader needs ([NN/g, accordions](https://www.nngroup.com/articles/accordions-on-desktop/)).

**For Centurion:**
- **holds:** step-through and linked are well supported; linking is the best-evidenced interaction here.
- **adjust:** every interactive part needs a **useful resting state**. A step-through shows the whole sequence at a glance (all steps visible, the current one lit), not only step 1. A toggle starts on the state that makes the point.
- **adjust:** the budget says prose over 500 words "goes in `<details>`". Folding is not cutting: what's folded is mostly unread. Make the rule **cut first; fold only what is optional** (sources, raw output, edge cases), and never a reason a decision depends on.

## 6. Decisions: aligned facts, consequences, no defaults

- **Aligned attributes are easier to compare and weigh.** People weigh differences on shared dimensions ("cost: 3 vs 9 model calls") more than one-off features ([Markman & Medin 1995](https://escholarship.org/content/qt11f7c376/qt11f7c376.pdf?t=sh6kbm), with debate on how strong). A dramatic feature only one option has still matters, so it needs its own line, not a forced blank in the others.
- **Few options at a time.** Working memory holds about four chunks (Cowan 2001). The famous choice-overload effect is weaker than its reputation (Scheibehenne et al.'s 2010 meta-analysis found a mean effect near zero), so the reason to keep options few is comprehension, not paralysis.
- **Defaults are decisions.** A preselected option is accepted far more often than it would be chosen. The no-preselection rule (6.5) is right.
- **Say what happens next.** Microsoft's human-AI guidelines include "convey the consequences of user actions" and "support efficient correction" ([Amershi et al. 2019](https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/)). The decision pattern's "what happens after each choice" and the Other answer cover both.

**For Centurion (holds):** rows with aligned facts, costs as visible as benefits, Other plus remark, no defaults, consequences per choice. **Adjust:** allow a one-line "only this option" fact, and cap a question at about four options before grouping (the budget's 7 is for lists, too many for options).

## 7. Sparring: make it easy to disagree

This is where a page differs from an article, and where the research is most direct about risk.

- **Explanations make people accept AI advice, right or wrong.** In Bansal et al.'s studies, explanations raised acceptance of the AI's recommendation whether or not it was correct, and didn't beat showing confidence ([CHI 2021](https://arxiv.org/abs/2006.14779)). A beautiful, convincing page is exactly that kind of explanation.
- **Thinking first reduces overreliance, but people dislike it.** Cognitive forcing (deciding before seeing the AI's answer, a checklist, ruling out an alternative) cut overreliance, and was rated the least pleasant ([Buçinca et al. 2021](https://arxiv.org/abs/2102.09692)).
- **Confidence in the AI lowers critical thinking.** Knowledge workers with more trust in GenAI reported less critical thinking; their effort moved to verifying and integrating ([Lee et al., CHI 2025](https://doi.org/10.1145/3706598.3713778)).
- **Short provocations help.** Sarkar argues AI output should be a fallible provocation, not an answer, and short critiques that propose alternatives induced critical thinking, as long as they don't become a constant barrage ([CACM 2024](https://cacm.acm.org/opinion/ai-should-challenge-not-obey), [Drosos et al. 2025](https://www.arxiv.org/pdf/2501.17247)).
- **Predicting before seeing improves understanding.** Readers who drew their guess before the real data appeared recalled and understood it better, and only with visuals, not text ([Kim, Reinecke & Hullman, CHI 2017](https://mucollective.northwestern.edu/files/2017-ExplainingTheGap-CHI.pdf)).
- **Pointing is cheap grounding.** Conversation partners keep a shared ground and choose the cheapest way to point at things ([Clark & Brennan 1991](https://web.stanford.edu/~clark/1990s/Clark,%20H.H.%20_%20Brennan,%20S.E.%20_Grounding%20in%20communication_%201991.pdf)). On a page, that's comment mode and stable names: "B, but with the fix from finding 2".

**For Centurion (new):**
- **A recommendation comes with its best counter-argument** and what would change the agent's mind, in one line each. That's a provocation the user can push on, without a barrage.
- **Confidence and verified vs inferred** per claim, as a quiet mark, not prose (the investigation pattern has this; extend it to decisions).
- **Stable names on everything the user may refer to:** option letters, numbered findings, named steps, and the agent uses the same names in chat. That makes sparring in the composer as cheap as comment mode.
- **An optional "your lean first"** for decisions that matter: the recommendation stays folded until the user picks or opens it. Not the default (people dislike it), but a pattern the guide offers when the agent judges the stakes high, or the user asks for it.
- **An optional prediction prompt** for explanations ("where do you think the time goes?" before the chart). It fits learning a system, not routine reports.

## 8. Agent-generated pages specifically

- **Generated pages are preferred over Markdown, and below experts.** Google's generative UI was overwhelmingly preferred over standard LLM Markdown output and comparable to expert-made sites in about half of the cases, but needed tool access, detailed system instructions and post-processing to get there ([Google Research 2025](https://research.google/blog/generative-ui-a-rich-custom-visual-interactive-user-experience-for-any-prompt/), [paper](https://arxiv.org/abs/2604.09577)).
- That supports the plan's bet: the guide and the checks matter more than the panel. It also says the gap to good pages is closed by instructions and a check after writing, not by a better model alone.

**For Centurion (holds):** `page_guide` per pattern, `show_page` checks, and layout warnings from the real render.

## 9. Checklist for reviewing the sample pages

For the next step, each sample page (`decision.html`, `plan.html`, `investigation.html` and the round pages) can be read against these. The first five are the ones with the strongest evidence.

1. **Headings alone tell the story.** Read only the headings: do they say the answer and the main claims?
2. **First screen:** what it's about, what's asked, and the shape of the rest (index or map with states).
3. **Nothing decorative.** Every element carries part of the explanation or the decision; nothing repeats.
4. **Words sit next to what they explain:** labels on the picture, notes on the code line.
5. **The still page works:** every interactive part makes its point before anyone clicks; nothing needed is folded.
6. Grouping by space, not boxes; colour only for state, action or identity.
7. Decisions: aligned facts, at most about four options, no default, consequences per choice, Other plus remark.
8. Sparring: the recommendation's best counter-argument, confidence or verified/inferred marks, stable names the user can refer to.
9. A picture made for the topic where the topic has a mechanism, and only there.
10. Reading cost: how long to get the answer (first screen) and to read it all (about 250 words a minute)?

## 10. Review of the guide and the kit (2026-11-27)

`guide/pages/` and `kit/` read against this note, and `docs/mockups/pages/kit-demo.html` checked at 560 px and 1100 px wide, in light and dark.

**Status:** all fourteen points are done, except the two optional modes in point 5 (`ask-first` and predict-first), which are left out for now. Syntax highlighting (point 11) was added afterwards. Assumptions became a numbered list under the conclusion in every pattern (in the plan's header, before the steps).

**What already matches the research.** `design.md` gets the big things right: answer first, headings as statements, proximity before hairlines before surfaces, three colour meanings, diagrams to scale with labels on them, "everything that matters must be readable without hovering", and the Don't/Do table. The patterns open with the answer, decisions end each option with `Then`, nothing is preselected, Other and the remark are built in, review findings have stable IDs, and `<c-code>` keeps evidence next to the claim. The kit renders cleanly at panel width in both themes; three-column decisions fall back to rows, as intended.

### Bugs and contradictions

1. **Option hues don't match what the guide tells the agent.** `components.md` says the first option gets `--id-0-…`, the second `--id-1-…`. `page.css` maps `data-hue="0"` to `--id-3`, `1` to `--id-2`, `2` to `--id-5`, and so on. An agent that follows the guide colours option A pink in its chart while the kit shows A in blue. On top of that, the UI's own `[data-hue='n']` means `--id-n`, so the same attribute means two different hues in the app and on the page. Fix: tell agents to put `data-hue="n"` (the option's index) on their own elements and use `var(--h-bg)` / `var(--h-fg)`, which `page.css` already defines globally, never raw `--id-` numbers for options. Then rename the kit's variable or attribute so it can't be mixed up with the app's.
2. **The agent can't know a repo's hue.** `plan.md` and `report.md` say "in the repo's identity hue", but the app picks it by hashing the folder name (`repoHue` in `ui/src/status.ts`). An agent can only guess, and a wrong guess breaks the rule that each thing keeps its hue. Fix: a `data-repo="auth"` attribute that `kit.js` turns into the same hue as the app, with the same hash.
3. **Step-through hides most of its content when nobody clicks.** `<c-steps>` ghosts later steps at `opacity: 0.18` and shows one caption at a time. `design.md` itself says no text below 0.45, and section 5 says the still page must make the point. At rest, a reader sees step 1 and a faint grid. Fix: ghost at about 0.4, and add a "Show all" mode that lists every caption in order. That mode also helps comment mode and standalone copies.

### Guide changes the research supports

4. **The skeletons use topic headings.** "How it happens", "Where in the code", "What was checked", "Steps", "Tracks", "Blocks": agents copy skeletons more faithfully than prose rules, so this contradicts `design.md`'s own rule at the point that matters most. Make the content headings claim placeholders (`<h2>The retry runs before the refresh</h2>`, with a comment saying a claim, not a topic). Labels of fixed lists (Risks, Settled, Check by hand) can stay.
5. **Sparring isn't in the guide yet** (section 7). The decision pattern asks for a recommendation and one sentence of why, and nothing that invites the user to disagree. Add a short section to `design.md` and a line to each pattern:
   - decision: under the recommendation, the strongest case against it and what would change your mind;
   - plan: the assumptions you want the user to check;
   - explanation and review: confidence, or verified vs guessed, per finding (the explanation pattern has the second; extend it).
   - Optional, offered by the guide rather than required: a `<c-decision ask-first>` that hides the Recommended label until the user picks or asks for it, for decisions that matter, and a "predict first" prompt for explanations.
6. **Option letters aren't stable names.** The kit gives letters by position, so adding or reordering an option in the next version changes what "B" means in the chat. Tell agents to add new options at the end and to name options in chat by letter and title ("B, Google Fonts"). Report rows have no IDs at all; give them some, like review findings.
7. **Folding isn't cutting.** `base.md` says prose over the budget goes "in a closed `<details>`". Change it to: cut first, and fold only what is optional (sources, raw output, edge cases).
8. **Too many options per question.** `components.md` allows "about six". Four before grouping fits working memory better.
9. **Show what the rest of a long page holds.** Only the decision pattern opens with a list of what follows. For any page over about two screens, the first screen should list its sections (an index, a map, or the review's linked top findings).
10. **The chat reply.** `base.md` says "don't repeat the page". Add what to say instead: one line on what the page holds and what you need from the user. The reader moves between two places, and the reply should send them to the page.

### Kit details

11. **`<c-code>` at panel width.** Lines in this codebase run past 560 px, so the marked part of a line is often scrolled out of view, and there's no syntax highlighting (the UI already ships highlight.js). Wrap long lines with a hanging indent when the panel is narrow; highlighting is lower priority.
12. **Too many primary buttons.** Each step-through's Next is a filled accent button, so two step-throughs on a page mean two primaries, against "the one primary button". A plain button, or accent text, is enough.
13. **Where "Recommended" sits (a judgment call).** It's at the right end of the title row in quiet 12.5 px text, which is the least-scanned place. Quiet suits the overreliance research. Placed next to the title, it would still be quiet but would be seen.
14. **The demo shows a pattern the guide bans.** The "How a turn's cost is counted" section is three sunken boxes with short paragraphs: the "grid of cards with short paragraphs" from the Don't table. It's also cramped at 560 px. And the demo puts three options in columns while the guide says columns only for two. The demo is the reference people compare against, so it should follow the guide.

## Sources

- NN/g: [text-scanning patterns](https://www.nngroup.com/articles/text-scanning-patterns-eyetracking/), [layer-cake pattern](https://www.nngroup.com/articles/layer-cake-pattern-scanning/), [banner blindness](https://www.nngroup.com/articles/banner-blindness-old-and-new-findings/), [accordions on desktop](https://www.nngroup.com/articles/accordions-on-desktop/)
- Assertion-evidence: [Garner & Alley 2013](https://www.ijee.ie/articles/Vol29-6/23_ijee2791ns.pdf), [ASEE 2011](https://peer.asee.org/assertion-evidence-slides-appear-to-lead-to-better-comprehension-and-recall-of-more-complex-concepts.pdf), [WashU summary](https://ctl.wustl.edu/in-powerpoint-its-the-headline-that-makes-the-difference/), [Penn State research page](https://writing.engr.psu.edu/research.html)
- Mayer: [research-based principles for multimedia instruction](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf), [Cambridge Handbook of Multimedia Learning chapter](https://www.cambridge.org/core/product/identifier/9781139547369%23C03520-12-1/type/BOOK_PART)
- Interactive articles: [Hohman, Conlen, Heer & Chau, Distill 2020](https://distill.pub/2020/communicating-with-interactive-articles/), [Conlen, Kale & Heer, EuroVis 2019](https://idl.uw.edu/papers/idyll-analytics), [McKenna et al., Visual Narrative Flow, EuroVis 2017](https://users.cs.utah.edu/~miriah/publications/narrative-flow.pdf), [Zhi, Ottley & Metoyer, EuroVis 2019](https://par.nsf.gov/servlets/purl/10334145), [vis4: In defense of interactive graphics](https://vis4.net/blog/in-defense-of-interactive-graphics)
- Decisions: [Markman & Medin and alignable differences](https://escholarship.org/content/qt11f7c376/qt11f7c376.pdf?t=sh6kbm), [Amershi et al., Guidelines for Human-AI Interaction, CHI 2019](https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/)
- AI reliance and sparring: [Bansal et al., CHI 2021](https://arxiv.org/abs/2006.14779), [Buçinca, Malaya & Gajos, CSCW 2021](https://arxiv.org/abs/2102.09692), [Lee et al., CHI 2025](https://doi.org/10.1145/3706598.3713778), [Sarkar, AI Should Challenge, Not Obey, CACM 2024](https://cacm.acm.org/opinion/ai-should-challenge-not-obey), [Drosos et al. 2025, provocations](https://www.arxiv.org/pdf/2501.17247), [Kim, Reinecke & Hullman, CHI 2017](https://mucollective.northwestern.edu/files/2017-ExplainingTheGap-CHI.pdf), [Clark & Brennan 1991](https://web.stanford.edu/~clark/1990s/Clark,%20H.H.%20_%20Brennan,%20S.E.%20_Grounding%20in%20communication_%201991.pdf)
- Generated UI: [Google Research blog 2025](https://research.google/blog/generative-ui-a-rich-custom-visual-interactive-user-experience-for-any-prompt/), [Generative UI: LLMs are Effective UI Generators](https://arxiv.org/abs/2604.09577)
- Cited from memory and not re-checked for this note: Shneiderman's mantra (1996), Cleveland & McGill (1984), Cowan (2001), Scheibehenne et al. (2010), [Bateman et al. (2010)](https://dl.acm.org/doi/10.1145/1753326.1753716).
