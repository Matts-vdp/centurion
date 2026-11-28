# Lanes

**Fits:** tracks or phases on one time axis, when the timing is the story.
**Cheaper:** an order without durations is a Timeline; a few tracks with one line each are Card rows or a table.

```html
<figure class="lanes" style="--span: 40">
  <div class="lanes-row" data-repo="auth"><span class="lanes-who">auth</span><div class="lanes-track"><i style="--from: 0; --to: 12"></i></div><span class="lanes-n">12 min</span></div>
  <div class="lanes-row" data-repo="web"><span class="lanes-who">web</span><div class="lanes-track"><i style="--from: 0; --to: 22"></i></div><span class="lanes-n">22 min</span></div>
  <div class="lanes-row" data-repo="api"><span class="lanes-who">api</span><div class="lanes-track"><i class="failed" style="--from: 12; --to: 31"></i></div><span class="lanes-n failed">failed</span></div>
  <div class="lanes-row" aria-hidden="true"><span></span><div class="lanes-track lanes-axis"><span style="--at: 0">0</span><span style="--at: 20">20</span><span style="--at: 40">40 min</span></div><span></span></div>
  <figcaption>api waited for auth's token format, then started at 12 min.</figcaption>
</figure>
<style>
  .lanes-row { display: grid; grid-template-columns: 56px minmax(0, 1fr) 64px; gap: 12px; align-items: center; padding: 3px 0; }
  .lanes-who { color: var(--hue-fg); font-weight: 500; font-size: 13.5px; }
  .lanes-track { position: relative; height: 14px; }
  .lanes-track i { position: absolute; inset-block: 0; left: calc(var(--from) / var(--span) * 100%); width: calc((var(--to) - var(--from)) / var(--span) * 100%); border-radius: 3px; background: var(--hue-bg); box-shadow: inset 0 0 0 1px var(--hue-fg); }
  .lanes-track i.failed { background: var(--failed-soft); box-shadow: inset 0 0 0 1px var(--failed); }
  .lanes-n { font: 13px var(--mono); color: var(--text-2); text-align: right; }
  .lanes-n.failed { color: var(--failed); }
  .lanes-axis { height: 18px; font: 12px var(--mono); color: var(--text-3); }
  .lanes-axis span { position: absolute; left: calc(var(--at) / var(--span) * 100%); translate: -50% 0; white-space: nowrap; }
  .lanes-axis span:first-child { translate: 0; }
  .lanes-axis span:last-child { translate: -100% 0; }
  .lanes figcaption { font-size: 12.5px; color: var(--text-3); }
</style>
```

**Adapt:** Set `--span` to the axis length and each bar's `--from` and `--to` in the same unit, so the browser places them. One row per track in the order the reader acts on them; `data-repo` gives the repo's hue (`data-hue="0"` to `"5"` for anything else). Only failure changes a bar's colour, and its word on the right says so. Two or three axis ticks with the unit on the last; the caption says what the timing shows.
