# Charts, Component Selection & Layout Guide

## Problem → Chart Mapping
| Question | Chart | Don't Do This |
| --- | --- | --- |
| How does it change over time? | `line` (≤3 series) or `area` (volume focus) | Line chart with <3 points or unordered categories |
| Which items are bigger/smaller? | `bar`; use `hbar` for long labels or >8 items | Unsorted nominal bars or overcrowded vertical labels |
| What share of the whole? | `donut` / `pie` (≤6 slices summing to whole) | Negative values, non-additive metrics, or >6 slices (use `hbar`) |
| How does composition shift over time? | `bar` or `area` with `stacked: true` (≤4 layers) | Stacking >4 layers or stacking a single series |
| Magnitude + rate together? | `bar` with rate series `"kind":"line","axis":"right"` + `unitRight` | Dual-axis when both series share the same unit |
| Single figure or progress toward target? | `Stat` (with optional `spark`) or `Progress` (`ring`/`bar` + `target`) | Using a `Chart` for one number |

## Data checks
Use one finite value per category in each series. Keep category order synchronized across series. Label both axes of a dual-axis chart. If data is incomplete, use a labeled table instead of inserting zeros. Prefer a short caption for units and sources on narrow screens.

## Composition & Anti-Nesting
- Root `Column` is best for single-flow views (`table`, `chart`, `form`, `auto`).
- Use `Row` of sibling `Card`s for `cards` comparisons (2–4 distinct items).
- Never nest a `Card` inside another `Card`. Never wrap a single child in a redundant container.
- Avoid decorative accent-stripe cards or heavy tinted `Callout` boxes for routine notes/footnotes; use `Text` (`variant: "caption"`) or `KeyValue` below a `Table` or `Chart`.
- Keep `Table` cells concise phrases; put brief methodology notes in `Text` (`variant: "caption"`) and reserve `Callout` for genuine blockers or risks.
- Separate distinct paragraphs with separate `Text` nodes inside a `Column`, or `\n` escapes within `Text.text`.
- Preserve original source URLs inline using Markdown links `[label](https://...)` inside `Text` or `Callout`.
- Never invent scores, rankings, trends, percentages, or unconfirmed figures.
