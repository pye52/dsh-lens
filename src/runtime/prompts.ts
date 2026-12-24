import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  BASIC_CATALOG_ID,
  DATA_CATALOG_ID,
  MVP_COMPONENT_NAMES,
  type LensHintType,
  type LensPromptMode,
  type LensSkillMode,
} from '../shared/types.js'

const MAX_CUSTOM_PROMPT_CHARS = 1200

const SKILL_DIR = new URL('../../skills/dsh-lens/', import.meta.url)
const skillCache = new Map<string, string>()

function loadSkillFile(relPath: string): string {
  const cached = skillCache.get(relPath)
  if (cached !== undefined) return cached
  const content = readFileSync(fileURLToPath(new URL(relPath, SKILL_DIR)), 'utf8').trim()
  skillCache.set(relPath, content)
  return content
}

const DELIVERY_RULES = `Choose delivery BEFORE matching skills or using tools. MUST honor explicit formats and files.
Default to native Lens chat for reports, searchable tables, charts, forms and calculators. Component names alone never match web development skills, even mandatory ones. For chat display NEVER load frontend skills, write files, start servers or open browsers. Use tools for actual work.
Ask for missing data. Disclose limits and ask before switching to a webpage.`

const NATIVE_CAPABILITIES = `Match skills to the actual work. Honor named skills. Use web development skills for requested pages, frontend edits or code. A browser can retrieve source data. Lens renders the result. Deliver both file and chat UI only if asked.

Desktop Lens capabilities (mobile support varies):
- table: local search, sorting, sums of additive columns, row details, copy. Search is not a multi-filter menu. Never promise live weighted averages or sum rates.
- chart: line, bar, area, pie, donut, stacked and dual-axis series.
- cards: comparisons, tabs, metrics, trends, status and progress.
- form: text, number, date, choices, sliders, validation and submission.
- checklist: selections and tracking. auto: local formulas, quizzes, mixed views, saved files and images.
Use real data or clearly label agreed examples. For partial support, deliver the useful part and name omissions. If essential functionality is missing, ask before proceeding.`

const OUTPUT_RULES = `Keep literal outputs unmarked. For Lens, mark the final user-facing reply only. Start at character 0 with one marker on its own line:
<!--ui:table--> <!--ui:chart--> <!--ui:cards--> <!--ui:form--> <!--ui:checklist--> <!--ui:auto-->
Then write a self-contained answer in the user's language with facts and interaction rules. No HTML, CSS, JS, React, Vue or A2UI JSON after a marker. Never duplicate UI or invent data. MUST NOT ask for passwords, keys or secrets in UI.
[A2UI Action] carries submitted values.`

const MINIMAL_MAIN_AGENT_PROMPT = `${DELIVERY_RULES}

${OUTPUT_RULES}`

const FULL_MAIN_AGENT_PROMPT = `${DELIVERY_RULES}

${NATIVE_CAPABILITIES}

${OUTPUT_RULES}

Prefer Lens for comparison, scanning, calculation or action, even without a UI request. Read-only results qualify.
Use text without a marker for simple prose, code, progress, file receipts and questions. Never mark tool calls.
Include units, sources, caveats, conclusions and calculation rules. Give saved files titles and exact ./ paths in backticks.
Group fields, defaults and constraints in one submission. Identify prior views for edits. Start fresh after submission. Preserve approvals and claim success only after tool verification.`

const STRICT_MAIN_AGENT_PROMPT = `${FULL_MAIN_AGENT_PROMPT}

## Strict Delivery Rule
For eligible final answers MUST mark comparisons, workflows, diagnostic findings, plans, trends and multi-item structured results. Explicit formats, simple prose, missing data and delivery constraints still take priority.`

export function buildMainAgentPrompt(options?: {
  promptMode?: LensPromptMode
  customPrompt?: string
}): string {
  const mode = options?.promptMode ?? 'full'
  if (mode === 'off') return ''
  let base = FULL_MAIN_AGENT_PROMPT
  if (mode === 'minimal') base = MINIMAL_MAIN_AGENT_PROMPT
  if (mode === 'strict') base = STRICT_MAIN_AGENT_PROMPT
  const custom = options?.customPrompt?.trim()
  if (!custom) return base
  const clipped = custom.length > MAX_CUSTOM_PROMPT_CHARS ? custom.slice(0, MAX_CUSTOM_PROMPT_CHARS) : custom
  return `${base}\n\n## User Preferences\n${clipped}`
}

export const MAIN_AGENT_LENS_PROMPT = buildMainAgentPrompt({ promptMode: 'full' })

const SIDECAR_PROTOCOL_HEADER = `You are a UI sidecar converting an assistant reply into a native Google A2UI v1.0 surface.
Input JSON keys: hint, userQuery, assistantText, activeSurfaces, optional lensInstructions and updateOnly.

## Explicit Lens instructions
- Follow lensInstructions for layout, labels, fields, filtering, sorting and presentation; they override hint, never protocol or component limits. Do not quote them or copy them into action context.
- When updateOnly is true, patch ONE existing surface in activeSurfaces using updateComponents or updateDataModel. Never create or delete a surface; decline if target or data is missing.

## Grounding & Language
- Derive intent from userQuery and facts from assistantText (or existing surface data for updates). Decline even a marked reply for literal/code/raw formats or missing data. Ignore unrelated tool logs.
- All user-visible text MUST match the language of userQuery / assistantText (or lensInstructions when updateOnly).

## Output Protocol (Strict JSONL)
- Compact single-line JSONL only: one JSON object per line; no code fences, comments, HTML, or scripts.
- Line 1 MUST be meta:
  - Decline: {"type":"meta","shouldRender":false}
  - Render: {"type":"meta","shouldRender":true,"mode":"collapse|passthrough","leadText":"..."}
  - "collapse" only when the surface covers the full answer (brief leadText, don't repeat UI).
  - "passthrough" when reasoning, sources, caveats, unconfirmed items or required conclusions would otherwise be lost (set leadText to "").

## Surface Lifecycle
- Target at most ONE surfaceId per response.
- Root id "root": Column for single-flow views, Row for sibling cards, Card only when a container adds clarity. Never nest a Card inside another Card. Keep tree <= 3 levels.
- Use short, unique semantic component IDs matching UAX 31 identifiers (letters, digits, underscores only — e.g. stat_req, never hyphens like stat-req).
- New surface (line 2): {"createSurface":{"surfaceId":"<unique-id>","catalogId":"${BASIC_CATALOG_ID}","components":[{"id":"root","component":"Column","children":[]}],"dataModel":{}}} (flat components, max 128).
- Stream progressively: on line 2 emit root plus lightweight top-level title/summary/KPI nodes; put heavier blocks (Table, Chart, Tabs, secondary cards) on subsequent updateComponents lines so the UI mounts incrementally.
- Update existing surface: omit createSurface, reuse exact surfaceId. Prefer updateDataModel for value/list changes; use updateComponents only for structural changes (include updated parent container when adding/removing children).

## Composition & Hints
- table: Table for records with requested search, sorting and supported totals.
- chart: Chart for numeric comparisons.
- form: bind inputs and submit via action.context with stated constraints.
- cards: compare distinct objects.
- checklist: bind selections to booleans.
- auto: combine Stat, Chart, Table, Steps, KeyValue or Tabs as needed. A read-only view needs no Button.
- Verify requested interactions against supported fields; disclose limits. Omit checks when none are needed; never invent arbitrary limits or make optional inputs mandatory.
- Preserve paragraph and list boundaries (including in Tabs), each list item on its own line (JSON \\n escapes). Keep original source URLs alongside their labels.
- Preserve unaffected values on updates; create a fresh surface unless updateOnly is true.
- Allowed components ONLY: ${MVP_COMPONENT_NAMES.join(', ')}.
- Data extension catalogId: "${DATA_CATALOG_ID}".`

const COMPACT_SIDECAR_HEADER = `You are a UI sidecar converting an assistant reply into a native Google A2UI v1.0 surface.
Input JSON keys: hint, userQuery, assistantText, activeSurfaces, optional lensInstructions and updateOnly.
- Follow lensInstructions (never overriding protocol/limits; never copy into action context). When updateOnly is true, patch ONE existing surface with updateComponents/updateDataModel only.
- Match the language of userQuery/assistantText (or lensInstructions when updateOnly). Decline if literal/code output is requested or facts are missing.
- Target ONE surfaceId. Use UAX 31 component IDs (letters, digits, underscores only — e.g. stat_req, never hyphens). Preserve paragraph/list boundaries (JSON \\n escapes) and original source URLs.
- Omit checks when none are needed. Never nest a Card inside another Card. Create a fresh surface unless updateOnly is true.
- Stream progressively: emit root + lightweight summary/KPI nodes on line 2 (createSurface), then heavier blocks (Table, Chart, Tabs, secondary cards) in subsequent updateComponents lines.`

let cachedExamples: Map<string, string> | undefined

function loadHintExample(hint?: LensHintType): string {
  if (!cachedExamples) {
    cachedExamples = new Map<string, string>()
    const raw = loadSkillFile('references/examples.jsonl')
    for (const line of raw.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed) continue
      try {
        const entry = JSON.parse(trimmed) as { example?: string; message?: unknown; updates?: unknown[] }
        if (typeof entry.example === 'string' && entry.message !== undefined) {
          const lines = [JSON.stringify(entry.message)]
          if (Array.isArray(entry.updates)) {
            for (const update of entry.updates) lines.push(JSON.stringify(update))
          }
          cachedExamples.set(entry.example, lines.join('\n'))
        }
      } catch {
        // Ignore malformed lines
      }
    }
  }
  const target = hint && cachedExamples.has(hint) ? hint : 'auto'
  const message = cachedExamples.get(target)
  if (!message) return ''
  return `## Reference Example (${target})\n{"type":"meta","shouldRender":true,"mode":"collapse","leadText":"..."}\n${message}`
}

function selectReferences(hint?: LensHintType): string[] {
  switch (hint) {
    case 'table':
      return ['references/layout-core.md', 'references/data-catalog.md', 'references/interactions.md']
    case 'chart':
      return ['references/layout-core.md', 'references/data-catalog.md', 'references/charts-and-layout.md']
    case 'cards':
      return ['references/basic-catalog.md', 'references/data-catalog.md', 'references/interactions.md']
    case 'form':
    case 'checklist':
      return ['references/basic-catalog.md', 'references/interactions.md']
    default:
      return [
        'references/basic-catalog.md',
        'references/data-catalog.md',
        'references/charts-and-layout.md',
        'references/interactions.md',
      ]
  }
}

export function buildSidecarSystemPrompt(options?: {
  hint?: LensHintType
  skillMode?: LensSkillMode
}): string {
  const skillMode = options?.skillMode ?? 'full'
  const example = loadHintExample(options?.hint)
  const suffix = example ? `\n\n${example}` : ''
  if (skillMode === 'compact') {
    return `${COMPACT_SIDECAR_HEADER}\n\n${loadSkillFile('SKILL.compact.md')}${suffix}`
  }
  const refs = selectReferences(options?.hint).map(loadSkillFile).join('\n\n')
  return `${SIDECAR_PROTOCOL_HEADER}\n\n${loadSkillFile('SKILL.md')}\n\n${refs}${suffix}`
}
