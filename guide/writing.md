# Writing an explanation

These rules hold for a reply with visuals and for a page.

## Choosing a form

Give each piece of an explanation the cheapest form that still carries its shape:
1. **Words:** a sentence, a list, a plain table.
2. **Components:** Card rows, Steps, Code, Bars, Ask.
3. **Mermaid:** when layout is the hard part (sequences, state machines, data models, loops).
4. **Your own figure:** SVG or HTML, a mockup, amounts to scale.
5. **Interactive:** a switch between options, a stepper through states, an input to try.

Go up a level only when the one below loses what the reader needs: the shape (a layout, a UI), the comparison (options lined up so only the difference shows) or the exploration (too many states to show still). Mix levels freely; the goal is the clearest form at its cost, not components or custom work. Levels 4 and 5 are HTML (`html: true` in a reply; any page).

| Shape | Forms that fit |
|---|---|
| Options with trade-offs | Card rows per option, `ok` / `bad`; the same mockup per option; one mockup with a switch |
| A UI or layout change | before and after in the same frame; one mockup with a toggle |
| A request or flow | a Row of Cards or Steps; a sequence diagram past three parties or with loops |
| A state machine | a stateDiagram; a stepper that fires the events |
| Findings | Card rows: the claim, how it was checked, a tone |
| Numbers, timing | Bars or a Timeline; lanes or a chart to scale |
| Properties across options | a plain table, the point in the last column |

## Reading order

Readers scan: the first lines, then the first words of each block, down the left edge.
- **The answer first.** The first lines say what this is about and what you ask of the user.
- **Claim first, evidence under it.** Each row, card, item and paragraph leads with what is true ("The bar read as a hole"), with its evidence as the quieter second line. Headings are claims too ("Resumed chats count their cost twice", not "Analysis"). Read alone, they tell the story.
- **Label and value only for attributes** (`Branch`, `Took`, `Retry limit`), values under a line. A topic as a label ("Colour", "Why") with prose beside it hides the point.
- **Tone shows the balance:** pros, cons and risks carry their tone and icon.
- **A visual is a figure:** a sentence before it says what to look at, the text after it says what it means. One idea per figure, where the explanation needs it; the same picture per option, so only the difference changes. Each option appears once: its reasons go inside its `Choice`, not in Cards before the question. Never for decoration or a single fact.
- **Questions where they are asked:** each right after the explanation or options it depends on, never collected at the end. Only a question that belongs to no section, such as what to do next, goes last.

## Writing

Plain words, short sentences, active voice, sentence case everywhere. Numbers instead of adjectives ("3 of 12 calls", not "several"). Name each thing one way throughout. No filler ("it's worth noting", "in order to") or stacked hedges. Link files instead of describing where they are (`file:src/auth.ts:40`, relative to your folder, the line optional) and experts by name (`expert:auth-fix`); links are checked.

## Making disagreement easy

- **Assumptions** you didn't check go right under the conclusion they support, numbered, one line each (`Assumes`), so the user can answer "2 is wrong: …".
- **A recommendation** says why, the strongest case against it, and what would change your mind. Don't make options look equal when one is clearly better.
- **Each finding** says how it was checked (a test, a log, a run, the code at a line) or is marked as a guess.
- **Stable names:** option letters, numbered assumptions and steps, IDs on findings and rows (`R1`, `T2`) stay the same across follow-ups.

## Budget

Paragraphs up to 3 sentences, about 60 words of prose before something else. Lists up to 7 items, options up to about 4, tables about 12 rows, diagrams about 10 nodes. Cut before you fold: hide only what is optional (sources, raw output, edge cases).

## Never

Coloured left borders or rails, a box around every block, grids of cards with short paragraphs, a label column of topics with prose beside it, stat tiles as an opener, `01 / 02 / 03` without a real order, a badge on every row, uppercase labels, emoji, gradients or glows, colour without meaning, a recap of what was just shown, a source line under every point, preselected options.
