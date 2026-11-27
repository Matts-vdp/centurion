Opens an HTML page you wrote in a panel beside the chat. The user reads it, picks options and comments on it; their answers and notes come with their next message.

**When.** When the user asks for a page. Unasked, only when it clearly beats a reply: a decision, a plan, an investigation, a review, a report on several tracks. Replies under about 150 words stay replies; one small picture goes in `show_visual`. One page per topic: on follow-ups, edit the same file in place, never rewrite it or start a new one.

**First** call `page_guide({ pattern, task })` (`decision`, `plan`, `explanation`, `review` or `report`; `task` is one line on what the page is for). It returns the design rules, components and a skeleton. Write the page once, in `.centurion/pages/<name>.html` unless the repo's instructions name another place.

**Explain each topic the way that suits it.** Where a picture explains better than words (a flow, a sequence, numbers to scale, before and after), draw one for this topic. Never for decoration.

**Budget.** The first screen says what the page is about and what you ask. Paragraphs up to 3 sentences, about 60 words of prose before something else, about 500 per page (extras in a closed `<details>`). Lists up to 7 items, tables about 12 rows, diagrams about 10 nodes.

**Never:** coloured left borders or rails, a box around every block, grids of cards or short paragraphs, stat tiles as an opener, uppercase labels, emoji, gradients or glows, heavy accent fills, colour without meaning, a recap of the body, preselected options.

**Then** fix what the tool's warnings name, and don't repeat the page in your reply.
