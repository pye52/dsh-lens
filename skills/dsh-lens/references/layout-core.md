# Google A2UI v1.0 Core Layout & Display Reference

Every node uses flat A2UI v1.0 fields (`id`, `component`, fields directly on the node — no `props` wrapper). Component IDs MUST be valid UAX 31 identifiers (letters, digits, underscores only — e.g. `stat_req`, NOT `stat-req`). All `@path` pointers MUST start with `"/"` and exist in `dataModel`.

- **`Column` / `Row`**: `children` (`string[]` or `{"componentId":"tpl","path":"/items"}`), optional `justify`, `align`, `weight`.
- **`List`**: `children` (`string[]` or template), optional `direction` (`vertical|horizontal`), `weight`.
- **`Card`**: `child` (single ID; wrap multiple items in a `Column`), optional `weight`. Never nest a `Card` inside another `Card`.
- **`Tabs`**: `tabs: [{"title":"...","child":"<id>"}]`.
- **`Modal`**: `trigger` (ID), `content` (ID).
- **`Divider`**: optional `axis` (`horizontal|vertical`).
- **`Text`**: `text` (string, `{"@path":"/..."}`, or `{"@call":...}`), optional `variant` (`body|caption`). Supports inline Markdown (`**bold**`, `*italic*`, `` `code` ``, `==mark==`, `[link](https://...)`).
- **`Icon`**: `name`.
- **`Image`**: `url`, optional `description`, `fit`, `variant`.
