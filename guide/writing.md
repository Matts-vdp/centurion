# Writing an explanation

These rules hold for a reply with visuals and for a page.

## A visual is a figure

- **Lead in, show, say what it means.** A sentence before the visual says what to look at; the visual carries the structure (the options, steps, items, numbers); the text after it says what the visual can't: what it means, why, your recommendation, what you need from the user. Don't list or restate what the visual shows; refer to it ("the second option").
- **Several small visuals beat one big one up front.** Put each where the explanation needs it: the flow where you explain the flow, the evidence under the claim it proves.
- **Explain each topic the way that suits it.** Draw where a picture explains better than words: a flow, a sequence, numbers to scale, before and after, a tree of what changes. Never for decoration, never for a single fact.

## Reading order

Readers scan: the first lines, then the first words of each block, down the left edge.
- **Each paragraph, row and list item starts with its point.** Background comes after, if at all.
- **Claims, not topics.** Headings on a page and the sentences that lead into a visual in a reply state what is true ("Resumed chats count their cost twice", not "Analysis"); read alone, they tell the story.
- **One idea per section,** in the order the reader needs them: what is true, why, what to do.
- **The answer first.** The first lines say what this is about and what you ask of the user.

## Writing

Plain words, short sentences, active voice, sentence case everywhere. Numbers instead of adjectives ("3 of 12 calls", not "several"). Name each thing one way throughout. No filler ("it's worth noting", "in order to") or stacked hedges. Link files instead of describing where they are (`file:src/auth.ts:40`, relative to your folder, the line optional) and experts by name (`expert:auth-fix`); links are checked.

## Making disagreement easy

A well-made explanation persuades whether it is right or not, so make its weak points easy to find and answer.
- **Assumptions** you didn't check (how it's deployed, who calls it, what the user wants) are listed right under the conclusion they support, numbered, one line each, so the user can answer "2 is wrong: …".
- **A recommendation** says why, the strongest case against it, and what would change your mind, one line each. Don't make options look equal when one is clearly better, and don't invent a weak option to fill a row.
- **Each finding** says how it was checked (a test, a log, a run, the code at a line) or is marked as a guess.
- **Stable names:** option letters (new options go at the end), numbered assumptions and steps, IDs on findings and rows (`R1`, `T2`) stay the same across follow-ups.

## Budget

Paragraphs up to 3 sentences, about 60 words of prose before something else. Lists up to 7 items, options up to about 4, tables about 12 rows, diagrams about 10 nodes. Cut before you fold: hide only what is optional (sources, raw output, edge cases).

## Never

Coloured left borders or rails, a box around every block, grids of cards with short paragraphs, stat tiles as an opener, uppercase labels, emoji, gradients or glows, colour without meaning, a recap of what was just shown, preselected options.

Instead of the usual agent look:
- A grid of cards with short paragraphs: aligned rows (label, fact) for points that compare, a diagram for points that connect.
- Stat tiles to open: the answer in a sentence; numbers inline, or bars to scale.
- `01 / 02 / 03` or a badge on every row: numbers only for a real order, badges only where one row differs.
- A source line under every point: one quiet line of sources at the end.
