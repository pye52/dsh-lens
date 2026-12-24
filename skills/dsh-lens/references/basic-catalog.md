# Google A2UI v1.0 Basic Catalog Reference

Every node uses **flat A2UI v1.0 fields** (`id`, `component`, component fields directly on the object — no `props` wrapper needed). All `@path` pointers MUST start with `"/"` and be initialized in `dataModel`.

Use stable IDs for updates. Keep input value types consistent with the bound data and submit the same values shown to the user.

## Layout
- **`Column` / `Row`**: `children` (`string[]` or dynamic template `{"componentId":"tpl","path":"/items"}`), optional `justify` (`start|center|end|spaceBetween|spaceAround|spaceEvenly|stretch`), `align` (`start|center|end|stretch`), `weight` (flex ratio number).
- **`List`**: `children` (`string[]` or `TemplateChildList`), optional `direction` (`vertical|horizontal`), `weight`.
- **`Card`**: `child` (single component ID; point to a `Column` for multiple items). Optional `weight`. **Never nest a `Card` inside another `Card`.**
- **`Tabs`**: `tabs: [{"title":"...","child":"<id>"}]`. Use for local view switching without round-trips.
- **`Modal`**: `trigger` (component ID), `content` (component ID).
- **`Divider`**: optional `axis` (`horizontal|vertical`).

## Display
- **`Text`**: `text` (string, `{"@path":"/..."}`, or `{"@call":...}`), optional `variant` (`h2|h3|body|caption`). Use `h2` for the single primary surface title, `h3` for section headings, `body` for prose (generous line-height), and `caption` for silver-gray footnotes/secondary notes. Supports safe inline Markdown (`**bold**`, `*italic*`, `` `code` ``, `==highlight==`, `[link](https://...)`). Use `{"@call":"formatString","args":{"value":"..."}}` for live interpolation.
- **`Icon`**: `name` (standard A2UI icon name, e.g. `check`, `warning`, `info`, `search`, `calendarToday`, `star`, `settings`).
- **`Image`**: `url`, optional `description`, `fit` (`contain|cover|fill|none|scaleDown`), `variant` (`icon|avatar|smallFeature|mediumFeature|largeFeature|header`).
- **`AudioPlayer` / `Video`**: `url`, optional `description` / `posterUrl`.

## Interactive & Inputs
- **`Button`**: `child` (ID of a `Text` node for label), optional `variant` (`primary|default|borderless`), `lockMode` (`"once"` default for confirmations, or `"editable"` for filter/choice re-submission), required `action`:
  `{"event":{"name":"<event_name>","context":{"key":{"@path":"/path"}}}}`
  Every value in `context` MUST be a `{"@path":"/..."}` binding or a primitive (`string | number | boolean`). Buttons without a valid `action` render disabled.
- **`TextField`**: `label`, `value` (`{"@path":"/<field>"}`), optional `placeholder`, `variant` (`"shortText" | "longText" | "number"` — **`"obscured"` is strictly forbidden**), `validationRegexp`.
- **`CheckBox`**: `label`, `value` (`{"@path":"/<bool>"}`).
- **`ChoicePicker`**: `label?`, `options: [{"label":"...","value":"..."}]`, `value` (`{"@path":"/<array>"}` initialized as `[]` or `["selected"]`), optional `variant` (`"mutuallyExclusive" | "multipleSelection"`), `displayStyle` (`"checkbox" | "chips"`), `filterable` (boolean).
- **`Slider`**: `label`, `value` (`{"@path":"/<num>"}`), `min`, `max`, optional `steps` (integer count of intervals).
- **`DateTimeInput`**: `label?`, `value` (`{"@path":"/<iso>"}`), optional `enableDate` (bool), `enableTime` (bool), `min`, `max`.

## Reactive Functions (`@call`) — Local-First Zero Round-Trip
- **Official Formatting Functions**:
  - `formatString({value})`: interpolates `${/path}` and nested calls inside strings.
  - `formatNumber({value, decimals?, grouping?})`
  - `formatCurrency({value, currency, decimals?, grouping?})`
  - `formatDate({value, format})`
  - `pluralize({value, zero?, one?, other})`
- **Bounded Pure Calculation & Logic Functions**:
  - `calc({expr, ...vars})`: safe math/comparison expression (`+ - * / % ^ < <= > >= == !=`, `abs min max clamp round floor ceil sign sqrt pow exp ln log sin cos tan if(c,a,b)`, constants `pi`, `e`, max 256 chars / 16 depth). Returns `null` on divide-by-zero / NaN.
    For currency or decimal display in `Stat`/`Text`, wrap `calc` in `formatCurrency` or `formatNumber({decimals})` instead of binding raw floats.
    Example: `{"@call":"formatCurrency","args":{"currency":"USD","decimals":2,"value":{"@call":"calc","args":{"expr":"price*qty*(1-off/100)","price":{"@path":"/price"},"qty":{"@path":"/qty"},"off":{"@path":"/off"}}}}}`
  - Comparisons: `eq({left,right})`, `neq`, `gt`, `gte`, `lt`, `lte`, `inList({value,list})`, `isEmpty({value})`, `notEmpty({value})`.
  - Logical: `and({values:[...]})`, `or({values:[...]})`, `not({value:expression})`.

## Validation (`@checks`) & Conditional Visibility (`@when`)
- **`@checks`**: Attach to individual input components for inline real-time validation OR to the submit `Button` for submit-time checks:
  `[{"condition":{"@call":"required","args":{"value":{"@path":"/mail"}}},"message":"Email is required"}]`
  Validators: `required`, `email`, `regex({value,pattern})`, `length({value,min?,max?})`, `numeric({value,min?,max?})`.
  Optional format example: `{"@call":"or","args":{"values":[{"@call":"not","args":{"value":{"@call":"required","args":{"value":{"@path":"/mail"}}}}},{"@call":"email","args":{"value":{"@path":"/mail"}}}]}}`
- **`@when`** (on any node): Hides node when false; hidden inputs skip validation and are excluded from submission.
  Supports compact form `{"field":"/plan","op":"eq|neq|in|not-in|gt|gte|lt|lte|empty|not-empty|checked","value":"pro"}` or A2UI DynamicBoolean (`{"@call":"eq","args":{"left":{"@path":"/plan"},"right":"pro"}}`).
