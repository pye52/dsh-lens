# Interaction rules

- Local operations: use native table search and sorting, details, Tabs, Modal and Quiz. Avoid submit buttons for local actions.
- Bind editable values to initialized @path entries. For live math bind a Slider or numeric TextField to a named calc argument. Never replace a changing result with a fixed value.
- A table's filtered rows are internal to the renderer. An independent Stat or KeyValue does not track the filtered subset. Never promise live weighted means or multi-column filter menus through filterable or total.
- For a decision, group the relevant inputs in one submission. Bind every submitted value in action.context. Use the user's actual constraints. Do not submit hidden or unrelated values.
- An action sends a request to the conversation. Preserve approval steps for external work. Default to one submission. Use editable only when repeated changes are intended.
- On refinement, patch values at their existing paths. Change nodes and affected parents only for structural edits. Keep unrelated choices and values. Start a new form for further input after submission unless updating an existing surface is explicitly required.
