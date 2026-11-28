# State walkthrough

**Fits:** a state machine the reader understands by firing its events.
**Cheaper:** a diagram of the states and their transitions is a Mermaid stateDiagram; a fixed sequence of steps is Steps.

```html
<figure class="walk" data-start="waiting" data-says="A run starts waiting for its time.">
  <ol class="walk-states" aria-label="States">
    <li data-state="waiting">waiting</li><li data-state="queued">queued</li><li data-state="running">running</li><li data-state="done">done</li><li data-state="failed">failed</li>
  </ol>
  <p class="walk-now" aria-live="polite"></p>
  <div class="walk-events">
    <button type="button" data-from="waiting" data-to="queued" data-says="The tick found the run due and put its message in the queue.">Due</button>
    <button type="button" data-from="queued" data-to="running" data-says="The agent took the message: the turn started.">Delivered</button>
    <button type="button" data-from="running" data-to="done" data-says="The turn ended with a reply.">Turn ends</button>
    <button type="button" data-from="running" data-to="failed" data-says="The turn ended with an error; it becomes the reason.">Turn fails</button>
    <button type="button" class="walk-reset">Start over</button>
  </div>
</figure>
<script>
  for (const fig of document.querySelectorAll('.walk')) {
    const show = (state, says) => {
      for (const s of fig.querySelectorAll('[data-state]')) s.toggleAttribute('data-now', s.dataset.state === state);
      for (const b of fig.querySelectorAll('[data-from]')) b.disabled = b.dataset.from !== state;
      fig.querySelector('.walk-now').innerHTML = `Now <b>${state}</b>. ${says}`;
    };
    const next = () => fig.querySelector('[data-from]:not(:disabled)')?.focus();
    for (const b of fig.querySelectorAll('[data-from]')) b.onclick = () => { show(b.dataset.to, b.dataset.says); if (b.disabled) next(); };
    fig.querySelector('.walk-reset').onclick = () => show(fig.dataset.start, fig.dataset.says);
    show(fig.dataset.start, fig.dataset.says);
  }
</script>
<style>
  .walk-states { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .walk-states li { padding: 3px 10px; border: 1px solid var(--line); border-radius: 6px; font: 13px var(--mono); color: var(--text-2); }
  .walk-states [data-now] { border-color: var(--accent-line); background: var(--accent-soft); color: var(--text); }
  .walk-now { min-height: 3em; font-size: 14px; }
  .walk-events { display: flex; flex-wrap: wrap; gap: 8px; }
  .walk-events button { padding: 4px 12px; font-size: 13.5px; }
  .walk-reset { margin-left: auto; background: none; color: var(--text-2); }
</style>
```

**Adapt:** One `li` per state, in the order a run usually takes. One button per event, named as the event (not the target state), with `data-from`, `data-to` and a `data-says` sentence on what just happened; an event possible from several states gets one button per source state. Events that can't fire from the current state stay visible but disabled, so the reader sees what is impossible. Keep the start sentence on the figure: the resting state explains on its own.
