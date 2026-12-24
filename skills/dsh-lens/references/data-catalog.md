# dsh-lens Data Extension Catalog Reference

All components below MUST include `"@catalogId":"https://github.com/pye52/dsh-lens/catalogs/data/v1"`.

- **`Stat`**: Key KPI metric with automatic number/unit typography and `tabular-nums`.
  - Fields: `label`, `value` (string/number or `@path`/`@call`), optional `delta` (e.g. `"+12.4%"` green, `"-3.1%"` red), `spark` (`number[]`, 2–40 points micro-trendline), `size` (`"hero"` — max 1 per surface), `tone` (`neutral|info|success|warn|danger`).
- **`Badge`**: Compact status pill.
  - Fields: `label` (string or `@path`), optional `tone` (`neutral|info|success|warn|danger`).
- **`Callout`**: Quiet neutral-surface note for genuine blockers, risks, or actionable alerts (uniform hairline border with subtle status dot — no decorative side/top accent stripe and no heavy tinted fill). For routine explanations or footnotes below tables/charts, prefer `Text(variant: "caption")` or `KeyValue`.
  - Fields: `content` (string, supports inline Markdown), optional `title`, `tone` (`info|success|warn|danger|neutral`).
- **`Progress`**: Completion or quota indicator.
  - Fields: `value` (number or `@path`), optional `max` (default `100`), `label`, `caption`, `variant` (`"bar" | "ring"`), `target` (numeric marker on bar), `tone` (`info|success|warn|danger`).
- **`Steps`**: Process or milestone progression.
  - Fields: `items: [{"label":"...","status":"done|current|todo|failed","detail?":"..."}]`.
- **`KeyValue`**: Aligned metadata/detail pairs.
  - Fields: `items: [{"label":"...","value":"...","tone?":"..."}]` (also accepts `pairs: [{"key","value"}]`).
- **`Table`**: Local-first interactive data table (numeric-aware sort, auto right-align, CSV formula-injection protection, Markdown/CSV copy, fullscreen modal for >3 cols or >6 rows).
  - Fields:
    - `columns: [{"key":"...","label":"...","type?":"text|num|delta|bar|ring|spark|badge","align?":"start|end"}]`
    - `rows: [{...}]` or `{"@path":"/..."}` (max 50 rows × 12 cols)
    - optional `filterable` (bool, text search only), `total` (bool, sums eligible numeric columns after filtering), `wrap` (bool, wraps long text cells), `details` (array aligned with `rows` for expandable row notes).
  - Use text for identifiers, num for quantities, delta for changes, bar/ring for relative magnitude, spark for trends and badge for status.
  - Enable total only if every summable column is additive. Numeric rates can be included in sums. Omit total on mixed quantity/rate tables when necessary. Never substitute a sum for a weighted mean or period comparison.
- **`Chart`**: CVD-safe light/dark SVG chart with interactive tooltips, CSV export, and fullscreen view.
  - Single-series form: `kind` (`bar|hbar|line|area|pie|donut`), `data: [{"label":"...","value":<number>}]` or `@path`.
  - Multi-series form: `kind` (`bar|hbar|line|area`), `categories: string[]`, `series: [{"label":"...","values":number[],"kind?":"bar|line","axis?":"left|right"}]`, optional `stacked` (bool), `unit`, `unitRight`.
- **`Quiz`**: Local-first self-grading question (zero model round-trip, retry supported).
  - Fields: `question`, `options` (`string[]`, ≥2), `answer` (0-based index, exact option string, or array for multi-select), optional `explain` (Markdown explanation shown after answering).
- **`ImageGallery`**: Workspace screenshot gallery (copies exact relative paths from `assistantText`; never invent paths or use URLs).
  - Fields: `items: [{"path":"./screenshots/result.png","title?":"...","description?":"..."}]`.
- **`File`**: Saved workspace report/attachment row.
  - Fields: `path`, optional `title`, `description`.
