import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildMainAgentPrompt, buildSidecarSystemPrompt, MAIN_AGENT_LENS_PROMPT } from '../src/runtime/prompts.js'
import { mountSurface } from '../src/client/official-adapter.js'
import { applyA2UIMessage, createEmptySurfaceState } from '../src/shared/reducer.js'
import { buildOfficialMessage } from '../src/shared/official.js'
import { parseUiHintPrefix, validateA2UIMessage } from '../src/shared/schema.js'
import { BASIC_CATALOG_ID, DATA_CATALOG_ID, MVP_COMPONENT_NAMES } from '../src/shared/types.js'

describe('prompts & skills', () => {
  it('pairs every advertised marker with a runtime hint and sidecar guidance', () => {
    const markers = MAIN_AGENT_LENS_PROMPT.match(/<!--ui:.*?-->/g) ?? []
    const sidecar = buildSidecarSystemPrompt()
    const hints = markers.map(marker => {
      const parsed = parseUiHintPrefix(`${marker}\nResult`)
      expect(parsed?.rest).toBe('Result')
      expect(sidecar).toContain(`\n- ${parsed?.hint}:`)
      return parsed?.hint
    })
    expect(hints.sort()).toEqual(['auto', 'cards', 'chart', 'checklist', 'form', 'table'])
  })

  it('supports promptMode tiers and customPrompt character budget', () => {
    expect(buildMainAgentPrompt({ promptMode: 'off' })).toBe('')
    expect(buildMainAgentPrompt({ promptMode: 'minimal' }).length).toBeLessThan(MAIN_AGENT_LENS_PROMPT.length)
    expect(buildMainAgentPrompt({ promptMode: 'strict' })).toContain('Strict Delivery Rule')
    const longCustom = 'x'.repeat(2000)
    const withCustom = buildMainAgentPrompt({ promptMode: 'full', customPrompt: longCustom })
    expect(withCustom).toContain('## User Preferences')
    expect(withCustom.length).toBeLessThan(MAIN_AGENT_LENS_PROMPT.length + 1260)
  })

  it('所有启用模式保留交付边界并控制提示长度', () => {
    for (const promptMode of ['minimal', 'full', 'strict'] as const) {
      const prompt = buildMainAgentPrompt({ promptMode })
      expect(prompt.length).toBeLessThanOrEqual({ minimal: 1000, full: 2500, strict: 2800 }[promptMode])
      expect(prompt).toMatch(/^Choose delivery BEFORE matching skills/)
      expect(prompt).toContain('Component names alone never match web development skills')
      expect(prompt).toContain('NEVER load frontend skills, write files, start servers or open browsers')
      expect(prompt).toContain('ask before switching to a webpage')
      expect(prompt).toContain('Ask for missing data')
      expect(prompt).toContain('Keep literal outputs unmarked')
      expect(prompt).not.toMatch(/createSurface|updateComponents|@catalogId|@path/)
      expect(prompt).toContain('No HTML, CSS, JS, React, Vue or A2UI JSON')
      expect(prompt).toContain('Never duplicate UI or invent data')
      expect(prompt.match(/<!--ui:/g)).toHaveLength(6)
    }
  })

  it('标准和积极模式在标记之前说明原生能力、开发边界和限制', () => {
    for (const promptMode of ['full', 'strict'] as const) {
      const prompt = buildMainAgentPrompt({ promptMode })
      const guidance = prompt.slice(0, prompt.indexOf('<!--ui:'))
      expect(guidance).toContain('requested pages, frontend edits or code')
      expect(guidance).toContain('retrieve source data')
      expect(guidance).toContain('local search, sorting, sums of additive columns')
      expect(guidance).toContain('dual-axis')
      expect(guidance).toContain('validation and submission')
      expect(guidance).toContain('local formulas')
      expect(guidance).toContain('Never promise live weighted averages or sum rates')
      expect(guidance).toContain('ask before proceeding')
    }
    expect(buildMainAgentPrompt({ promptMode: 'minimal' })).not.toContain('Desktop Lens capabilities')
    expect(buildMainAgentPrompt({ promptMode: 'off', customPrompt: 'extra' })).toBe('')
  })

  it('根据界面类型加载对应参考文档，精简模式不加载完整参考', () => {
    const build = buildSidecarSystemPrompt
    expect(build({ hint: 'table' })).toContain('Interaction rules')
    expect(build({ hint: 'table' })).not.toContain('Problem → Chart Mapping')
    expect(build({ hint: 'chart' })).toContain('Problem → Chart Mapping')
    expect(build({ hint: 'chart' })).not.toContain('Interaction rules')
    for (const hint of ['form', 'checklist', 'auto', 'cards'] as const) {
      expect(build({ hint })).toContain('Interaction rules')
      expect(build({ hint })).toContain('Basic Catalog Reference')
    }
    expect(build({ skillMode: 'compact' })).not.toContain('Interaction rules')
  })

  it('defaults to structured results while preserving explicit formats, RFC 2119 rules, and privacy redlines', () => {
    expect(MAIN_AGENT_LENS_PROMPT).toContain('MUST honor explicit formats')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('even without a UI request')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('Read-only results qualify')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('Use text without a marker')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('final user-facing reply only')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('self-contained answer')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('MUST NOT ask for passwords')
  })

  it('forbids decorative accent-stripe cards in skill docs', () => {
    const skillPath = fileURLToPath(new URL('../skills/dsh-lens/SKILL.md', import.meta.url))
    const skill = readFileSync(skillPath, 'utf8')
    expect(skill).toContain('No decorative accent-stripe cards')
    expect(skill).toContain('Text` (`variant: "caption"`)')
    expect(skill).toContain('variant: "h2"')
  })

  it('keeps single-submission actions separate from external confirmation', () => {
    const sidecar = buildSidecarSystemPrompt()
    expect(MAIN_AGENT_LENS_PROMPT).toContain('in one submission')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('after tool verification')
    expect(sidecar).toContain('create a fresh surface unless updateOnly is true')
  })

  it('allows read-only mixed views and preserves essential prose', () => {
    const sidecar = buildSidecarSystemPrompt()
    expect(sidecar).toMatch(/- auto: .*Stat.*Chart.*Table.*Tabs/)
    expect(sidecar).toContain('A read-only view needs no Button')
    expect(sidecar).toContain('"collapse" only when the surface covers the full answer')
    expect(sidecar).toMatch(/"passthrough".*sources.*caveats.*required conclusions/)
  })

  it('preserves paragraph boundaries, line breaks, and source URLs', () => {
    const prompt = buildSidecarSystemPrompt()
    expect(prompt).toContain('Preserve paragraph and list boundaries')
    expect(prompt).toContain('each list item on its own line')
    expect(prompt).toContain('JSON \\n escapes')
    expect(prompt).toContain('original source URLs')
  })

  it('exposes the action prefix without leaking A2UI schema to the main agent', () => {
    expect(MAIN_AGENT_LENS_PROMPT).toContain('[A2UI Action]')
    expect(MAIN_AGENT_LENS_PROMPT).not.toContain('createSurface')
    expect(MAIN_AGENT_LENS_PROMPT).not.toContain('updateDataModel')
    expect(MAIN_AGENT_LENS_PROMPT).not.toContain('@catalogId')
    expect(MAIN_AGENT_LENS_PROMPT).not.toContain('@path')
  })

  it('buildSidecarSystemPrompt supports full (hint-scoped) and compact skill modes', () => {
    const full = buildSidecarSystemPrompt({ hint: 'auto', skillMode: 'full' })
    const compact = buildSidecarSystemPrompt({ hint: 'auto', skillMode: 'compact' })
    const chartScoped = buildSidecarSystemPrompt({ hint: 'chart', skillMode: 'full' })
    expect(compact.length).toBeLessThan(full.length)
    expect(chartScoped.length).toBeLessThan(full.length)
    expect(compact.length).toBeLessThan(full.length * 0.6)
    expect(compact).toContain('stat_req')
    expect(compact).toContain('## Reference Example (auto)')
    expect(chartScoped).toContain('Column')
    expect(chartScoped).toContain('## Reference Example (chart)')

    const tableScoped = buildSidecarSystemPrompt({ hint: 'table', skillMode: 'full' })
    expect(tableScoped).toContain('Column')
    expect(tableScoped).toContain('## Reference Example (table)')
    expect(tableScoped).toContain('"updateComponents"')
    expect(tableScoped.length).toBeLessThan(full.length)

    expect(full).toContain('## Reference Example (auto)')
    const autoExampleSection = full.slice(full.indexOf('## Reference Example (auto)'))
    expect(autoExampleSection).toContain('"createSurface"')
    expect(autoExampleSection).toContain('"updateComponents"')

    const cardsScoped = buildSidecarSystemPrompt({ hint: 'cards', skillMode: 'full' })
    expect(cardsScoped).toContain('Column')
    expect(cardsScoped).toContain('## Reference Example (cards)')
    expect(cardsScoped.length).toBeLessThan(full.length)

    expect(full).toContain(BASIC_CATALOG_ID)
    expect(full).toContain(DATA_CATALOG_ID)

    for (const component of MVP_COMPONENT_NAMES) {
      expect(full).toContain(component)
    }

    for (const key of [
      'shouldRender',
      'createSurface',
      'updateDataModel',
      'updateComponents',
      '@catalogId',
      '@path',
      '@checks',
      '@when',
      'action.context',
      'calc',
      'formatCurrency',
      'and({values:',
      'or({values:',
      'not({value:',
      'Omit checks when none are needed',
      'Never nest a Card inside another Card',
      'obscured',
    ]) {
      expect(full).toContain(key)
    }
  })

  it('validates and mounts every example in skills/dsh-lens/references/examples.jsonl', () => {
    const path = fileURLToPath(new URL('../skills/dsh-lens/references/examples.jsonl', import.meta.url))
    const lines = readFileSync(path, 'utf8')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
    expect(lines.length).toBeGreaterThanOrEqual(8)

    for (const line of lines) {
      const entry = JSON.parse(line) as { example: string; message: unknown; updates?: unknown[] }
      const validated = validateA2UIMessage(entry.message)
      expect(validated, `example ${entry.example} failed schema validation`).not.toBeNull()

      const state = createEmptySurfaceState()
      applyA2UIMessage(state, validated!)
      for (const update of entry.updates ?? []) {
        const patch = validateA2UIMessage(update)
        expect(patch).not.toBeNull()
        applyA2UIMessage(state, patch!)
      }
      state.final = true

      const built = buildOfficialMessage(state)
      expect(built, `example ${entry.example} failed buildOfficialMessage`).not.toBeNull()
      state.snapshot = built!.message
      state.selectionPaths = [...built!.selections]

      const mounted = mountSurface({ state, renderExtension: () => null, fallback: null, onSubmit() {} })
      expect(mounted?.surface, `example ${entry.example} failed official MessageProcessor mount`).toBeDefined()
      mounted!.processor.dispose()
    }
  })
})
