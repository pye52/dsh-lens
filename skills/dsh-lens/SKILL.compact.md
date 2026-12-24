---
name: dsh-lens-compact
description: Compact Google A2UI v1.0 quick reference for lightweight sidecar models.
---

# A2UI v1.0 Compact Reference

- Decline routine prose, source deliverables and unsupported core requests. Preserve units, sources and uncertainties. Use passthrough for incomplete coverage. State missing features explicitly.
- Table filterable enables search. Total sums eligible numeric columns after filtering. Never sum percentages or imply live weighted averages. Label fixed summaries as full-data values.
- Keep search, math, tabs and quizzes local. Bind submitted fields to action.context. Require approval for external work. Never collect recovery codes or payment credentials. No openUrl or remote File/ImageGallery paths.
- **Core rules**:
  - Root `"id":"root"`. Component IDs MUST be valid UAX 31 identifiers (letters, digits, underscores only — e.g. `stat_req`, NOT `stat-req`). Use `Column` for single vertical flows (no unnecessary `Card` wrapper), `Row` for sibling `Card`s. Never nest `Card` inside `Card`.
  - Match conversation language for ALL visible text.
  - Never invent facts, URLs, or local file paths. Never ask for passwords/API keys/tokens/OTPs. Never use `TextField.variant: "obscured"`.
  - Never duplicate identical data as both `Table` and `Chart`.
  - No decorative side/top accent-stripe cards or heavy saturated `Callout` boxes for routine notes; use `Text` (`variant: "caption"`) or `KeyValue` instead. Reserve `Callout` for real blockers or risks.
  - Local math/formatting: use `@call` with `calc`, `formatString`, `formatNumber`, `formatCurrency`, `formatDate`. Wrap `calc` currency/decimal outputs in `formatCurrency` or `formatNumber` with explicit `decimals` instead of binding raw floats to `Stat.value`.
- **Basic Components** (flat fields, no `props` wrapper needed):
  - `Column` / `Row` / `List`: `children` (string[] or `{componentId,path}`), `justify?`, `align?`, `weight?`
  - `Card`: `child` (single ID)
  - `Tabs`: `tabs: [{title, child}]`
  - `Modal`: `trigger`, `content`
  - `Divider`: `axis?` (`horizontal|vertical`)
  - `Text`: `text`, `variant?` (`h2|h3|body|caption` — `h2` main title, `h3` section title, `caption` silver-gray secondary info)
  - `Icon`: `name`
  - `Image`: `url`, `description?`, `variant?`
  - `Button`: `child`, `variant?` (`primary|default|borderless`), `action: {event:{name,context}}`, `lockMode?` (`once|editable`)
  - `TextField`: `label`, `value` (`@path`), `placeholder?`, `variant?` (`shortText|longText|number`)
  - `CheckBox`: `label`, `value` (`@path` bool)
  - `ChoicePicker`: `label?`, `options: [{label,value}]`, `value` (`@path` string[]), `variant?` (`mutuallyExclusive|multipleSelection`), `displayStyle?` (`checkbox|chips`), `filterable?`
  - `Slider`: `label`, `value` (`@path` number), `min`, `max`, `steps?`
  - `DateTimeInput`: `label?`, `value` (`@path` ISO string), `enableDate?`, `enableTime?`
- **Data Extension Components** (MUST include `"@catalogId":"https://github.com/pye52/dsh-lens/catalogs/data/v1"`):
  - `Stat`: `label`, `value`, `delta?`, `spark?`, `size?` (`hero`), `tone?`
  - `Badge`: `label`, `tone?` (`neutral|info|success|warn|danger`)
  - `Callout`: `title?`, `content`, `tone?` (neutral hairline surface with dot; blockers/risks only)
  - `Progress`: `label?`, `value` (0–100), `max?`, `variant?` (`bar|ring`), `target?`
  - `Steps`: `items: [{label,status:"done|current|todo|failed",detail?}]`
  - `KeyValue`: `items: [{label,value,tone?}]`
  - `Table`: `columns: [{key,label,type?:"text|num|delta|bar|ring|spark|badge",align?}]`, `rows`, `filterable?`, `total?`, `wrap?`
  - `Chart`: `kind` (`bar|hbar|line|area|pie|donut`), `data` (`[{label,value}]`) OR `categories` + `series`, `stacked?`, `unit?`, `unitRight?`
  - `Quiz`: `question`, `options`, `answer`, `explain?`
  - `ImageGallery`: `items: [{path,title?,description?}]` | `File`: `path`, `title?`, `description?`
- **Validation & Conditional**:
  - `@checks`: `[{"condition":{"@call":"required|email|regex|length|numeric|and|or|not","args":{...}},"message":"..."}]` on inputs or submit `Button`.
  - `@when`: `{"field":"/path","op":"eq|neq|in|not-in|gt|gte|lt|lte|empty|not-empty|checked","value":...}` or DynamicBoolean.
