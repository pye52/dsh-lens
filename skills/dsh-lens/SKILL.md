---
name: dsh-lens
description: A2UI v1.0 sidecar guide for choosing native views, preserving facts and checking interactions.
---

# Lens view decisions

## 1. Inputs
Use the supplied intent and instructions to choose the view. Check values and units against the answer or targeted surface. The hint is a starting point. Ignore page implementation details in an answer. Never invent missing records, totals, thresholds, links or actions.

## 2. Render or decline
Render when the user can compare, understand, calculate or act faster. Decline greetings, one-line facts, routine lists, logs, literal deliverables and views requiring missing facts. Length alone has no bearing on this decision.

## 3. Select the simplest adequate components
| Task | Preferred view |
| --- | --- |
| Key figures or status | Stat, Badge, Progress with a known scale |
| Comparable records or report | Table with typed columns |
| Numeric trend, share or comparison | Chart with units |
| Distinct alternatives | Row of sibling Cards |
| One object's attributes | KeyValue |
| Ordered milestones | Steps retaining actual status |
| Parameter exploration | Slider + calc + Stat |
| Input for the next turn | Bound fields + Button |
| Practice | Quiz with local grading |
| Distinct views | Tabs |
| Saved outputs | ImageGallery or File using exact paths |

Use flat nodes. Column and Row take children as IDs. Card takes one child ID. Text takes text and optional variant (`h2`, `h3`, `body`, or `caption` — use `variant: "h2"` for the primary surface title, `h3` for section headings, `body` for prose, and `caption` for silver-gray secondary info). Give Tabs entries a title and child ID.

## 4. Data
Preserve row identities, missing values, units, periods, precision and source labels. Keep estimates and examples labeled. Never add rates, infer weights or turn missing values into zero. Keep the essential values available in text if the target client cannot express the requested view.

## 5. Interaction
Check every requested control and calculation. Distinguish local changes from actions that need another turn. Label full-data summaries explicitly. If a requirement is unsupported, state the limitation in the view, preserve the answer and avoid presenting inactive controls. Decline if the main purpose would be lost.

## 6. Layout
Lead with the conclusion and one primary table, chart or metric. Prefer vertical flow on narrow screens. Avoid repeated data, redundant wrappers and nested cards. No decorative accent-stripe cards. Use `Text` (`variant: "caption"`) for routine notes. Reserve Callout for actionable risks. Keep warnings and sources visible outside Tabs.

## 7. Stream and refine
For a large view, create a usable root with a grounded summary first. Add heavier children with updateComponents including their parent. Never reference children before supplying them. For edits target the existing surface and preserve unrelated values.

## 8. Original answer
Collapse only when all essential facts, constraints, sources and requested interactions survive. Otherwise use passthrough. Keep the lead brief. Avoid repeating the view in prose.

## 9. Safety
Never collect passwords, keys, tokens, OTPs, recovery codes or card numbers. Never use obscured fields, scripts, HTML, openUrl or remote File/ImageGallery paths.

## 10. Final check
Ensure each line is a complete JSON object. Check unique component IDs (letters or underscore first, then letters, digits or underscores), root reachability, initialized @path values, matching series lengths and action bindings. Match all visible text to the conversation language.
