# Before and after to scale

**Fits:** two to five amounts of one kind where the difference in size is the point.
**Cheaper:** amounts in a reply's visual are `Bars`; numbers that say it alone go inline or in a plain table.

```html
<figure class="scale" style="--max: 340">
  <div class="scale-row"><span>Before</span><i style="--v: 120"></i><b>120 ms</b></div>
  <div class="scale-row worse"><span>After</span><i style="--v: 340"></i><b>340 ms</b></div>
  <figcaption>p95 of /checkout on one axis from 0 to 340 ms: the retry nearly triples it.</figcaption>
</figure>
<style>
  .scale-row { display: grid; grid-template-columns: 64px minmax(0, 1fr) 72px; gap: 12px; align-items: center; padding: 3px 0; }
  .scale-row span { font-size: 13.5px; color: var(--text-2); }
  .scale-row i { height: 14px; width: calc(var(--v) / var(--max) * 100%); border-radius: 3px; background: var(--fill-2); }
  .scale-row.worse i { background: var(--failed-soft); box-shadow: inset 0 0 0 1px var(--failed); }
  .scale-row.better i { background: var(--done-soft); box-shadow: inset 0 0 0 1px var(--done); }
  .scale-row b { font: 400 13px var(--mono); text-align: right; }
  .scale figcaption { font-size: 12.5px; color: var(--text-3); }
</style>
```

**Adapt:** Set `--max` to the largest value and each bar's `--v` to its real number, so the browser computes the widths; never estimate a width. All bars share one axis that starts at zero. Only the bar that makes the point gets `worse` or `better`; the rest stay neutral. The caption names the measure, the axis and what the difference means.
