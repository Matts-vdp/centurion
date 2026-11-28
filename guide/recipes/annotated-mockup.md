# Annotated mockup

**Fits:** findings or changes about places in a UI, as numbered pins.
**Cheaper:** a finding about code is Code with the line marked; one place needs no pins, only the mockup and a sentence.

```html
<figure class="ann">
  <div class="ann-shot">
    <div class="ann-ui">
      <div class="ann-bar ann-at" data-pin="1"><span>Use</span><span>Comment</span><span class="ann-gap"></span><span class="ann-at" data-pin="2">Reload · Open · Save</span></div>
      <div class="ann-page"><i style="width: 60%"></i><i style="width: 85%"></i><i style="width: 40%"></i></div>
    </div>
  </div>
  <ol class="ann-notes">
    <li><b>The bar reads as a hole.</b> It uses <code>--sunken</code>, darker than the canvas on both sides.</li>
    <li><b>Rare actions sit at the same level.</b> Reload, Open and Save weigh as much as Use and Comment.</li>
  </ol>
</figure>
<script>
  for (const fig of document.querySelectorAll('.ann')) {
    const at = [...fig.querySelectorAll('[data-pin]')].sort((x, y) => x.dataset.pin - y.dataset.pin);
    fig.querySelectorAll('.ann-notes li').forEach((li, i) => {
      li.tabIndex = 0;
      const on = (v) => at[i]?.toggleAttribute('data-on', v);
      li.onmouseenter = li.onfocus = () => on(true);
      li.onmouseleave = li.onblur = () => on(false);
    });
  }
</script>
<style>
  .ann-shot { padding: 24px 20px 20px; border-radius: 12px; background: var(--fill); }
  .ann-ui { border-radius: 8px; background: var(--canvas); font-size: 12.5px; color: var(--text-2); }
  .ann-bar { display: flex; flex-wrap: wrap; gap: 12px; padding: 8px 12px; border-radius: 8px 8px 0 0; background: var(--sunken); }
  .ann-gap { flex: 1; }
  .ann-page { display: grid; gap: 10px; padding: 16px 12px; }
  .ann-page i { height: 8px; border-radius: 4px; background: var(--fill); }
  .ann-at { position: relative; }
  .ann-at::after { content: attr(data-pin); position: absolute; top: -14px; left: -14px; display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; box-shadow: 0 0 0 3px var(--fill); background: var(--text); color: var(--canvas); font: 600 11.5px var(--font); transition: scale 150ms; }
  .ann-at[data-on]::after { scale: 1.2; background: var(--accent); color: var(--on-accent); }
  .ann-at[data-on] { outline: 1.5px solid var(--accent-line); outline-offset: 2px; border-radius: 4px; }
  .ann-notes { display: grid; gap: 8px; margin: 0; padding-left: 24px; }
  .ann-notes li { padding: 2px 4px; border-radius: 4px; }
  .ann-notes li:hover, .ann-notes li:focus-visible { background: var(--accent-soft); }
</style>
```

**Adapt:** Draw only the part of the UI the notes are about, with plain elements on the tokens and real labels; no screenshots of text. Put `class="ann-at" data-pin="n"` on the element a note is about: the pin sits on its top-left corner and follows the layout at any width. Number the pins in reading order, with the matching note in the same position of the list. Each note leads with its claim; use finding IDs (`R1`) in the note when the page has them. Hovering or focusing a note lights its pin and outlines its element.
