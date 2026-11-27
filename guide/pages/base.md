Opens an HTML page you wrote in a panel beside the chat. The user reads it, picks options and comments on it; their answers and notes come with their next message.

**When.** When the user asks for a page. Unasked, only when it clearly beats a reply: a decision, a plan, an investigation, a review, a report on several tracks. Replies under about 150 words stay replies; one small picture goes in `show_visual`.

**First** call `page_guide({ pattern, task })` (`decision`, `plan`, `explanation`, `review` or `report`; `task` is one line on what the page is for). It returns the design rules, components and a skeleton. Write the page in `.centurion/pages/<name>.html` unless the repo's instructions name another place.

**One page per topic.** On follow-ups, edit the same file in place; rewrite it only when it becomes a different page, and even then keep its `<style>`. To remove or replace a long section, don't send its old text to Edit: delete its lines (from your last Read) with one shell command, then insert only the new part.

**Explain each topic the way that suits it.** Where a picture explains better than words (a flow, a sequence, numbers to scale, before and after), draw one for this topic. Never for decoration.

**Headings are claims,** not topics ("Resumed chats count their cost twice", not "Analysis"): read alone, they tell the page's story. **Make disagreeing easy:** a recommendation names what speaks against it, and the assumptions you didn't check are listed where the reader sees them.

**Budget.** The first screen says what the page is about and what you ask. Paragraphs up to 3 sentences, about 60 words of prose before something else, about 500 per page. Cut before you fold: a closed `<details>` only for what is optional (sources, raw output, edge cases). Lists up to 7 items, options up to about 4, tables about 12 rows, diagrams about 10 nodes.

**Never:** coloured left borders or rails, a box around every block, grids of cards or short paragraphs, stat tiles as an opener, uppercase labels, emoji, gradients or glows, heavy accent fills, colour without meaning, a recap of the body, preselected options.

**Keeping a page** for others (in `docs/`, say): `export_page({ path, to })` writes a standalone copy that opens without Centurion; don't copy the file yourself.

**Then** fix what the tool's warnings name. In your reply, say in one line what the page holds and what you need from the user; don't repeat the page.
