# Option switch

**Fits:** options that look different (a UI, a layout), one at a time in the same frame.
**Cheaper:** options that differ in what they cost and give are Card rows per option; two small options the reader should see at once go side by side.

```html
<figure class="sw">
  <div class="sw-tabs" role="group" aria-label="Option shown">
    <button type="button" aria-pressed="false" data-show="a">A, the bell only</button>
    <button type="button" aria-pressed="true" data-show="b">B, both places <small>Recommended</small></button>
  </div>
  <div class="sw-frame" data-for="a" hidden>
    <div class="sw-win"><b>Desktop alerts</b>
      <div class="sw-row"><span>Turn ended</span><span>On</span></div>
    </div>
  </div>
  <div class="sw-frame" data-for="b">
    <div class="sw-win"><b>Desktop alerts</b>
      <div class="sw-row"><span>Turn ended</span><span>On</span></div>
      <div class="sw-row sw-diff"><span>For this agent</span><span>Default · On · Off</span></div>
    </div>
  </div>
  <figcaption>What differs between the options is outlined.</figcaption>
</figure>
<script>
  for (const fig of document.querySelectorAll('.sw')) for (const b of fig.querySelectorAll('.sw-tabs button')) b.onclick = () => {
    for (const x of fig.querySelectorAll('.sw-tabs button')) x.setAttribute('aria-pressed', String(x === b));
    for (const f of fig.querySelectorAll('.sw-frame')) f.hidden = f.dataset.for !== b.dataset.show;
  };
</script>
<style>
  .sw-tabs { display: inline-flex; gap: 2px; padding: 3px; border-radius: 8px; background: var(--fill); justify-self: start; }
  .sw-tabs button { padding: 4px 12px; background: none; color: var(--text-2); font-size: 13.5px; }
  .sw-tabs button:hover { background: var(--fill-2); }
  .sw-tabs [aria-pressed='true'] { background: var(--raised); color: var(--text); }
  .sw-tabs small { margin-left: 6px; color: var(--accent-text); }
  .sw-frame { padding: 20px; border-radius: 12px; background: var(--fill); }
  .sw-win { display: grid; gap: 4px; max-width: 320px; padding: 12px 14px; border-radius: 8px; background: var(--raised); font-size: 13.5px; }
  .sw-row { display: flex; justify-content: space-between; gap: 16px; padding: 4px 6px; color: var(--text-2); }
  .sw-diff { outline: 1.5px solid var(--accent-line); outline-offset: 1px; border-radius: 4px; color: var(--text); }
  .sw figcaption { font-size: 12.5px; color: var(--text-3); }
</style>
```

**Adapt:** One `.sw-frame` per option, each the same cropped part of the UI drawn with plain elements, with what differs marked `.sw-diff`. Buttons follow the order of the `Ask`'s Choices, so their letters match, with the same titles; the recommended option is labelled and starts pressed, its frame shown. The switch only shows; the answer is an `Ask` right after the figure (in a reply, a ```visual block), so the user gets Other, remarks and a settled state. On a page, put `data-choice="<ask>:<key>"` on each frame: the shown frame is then the option the reader picks, and the Ask lists no rows of its own. Keep the first frame meaningful on its own: a reader who never clicks sees the recommendation.
