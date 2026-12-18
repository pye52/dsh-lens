import { describe, expect, it } from 'vitest'
import { buildSidecarSystemPrompt, MAIN_AGENT_LENS_PROMPT } from '../src/runtime/prompts.js'
import { parseUiHintPrefix } from '../src/shared/schema.js'
import { BASIC_CATALOG_ID, DATA_CATALOG_ID, MVP_COMPONENT_NAMES } from '../src/shared/types.js'

describe('prompts', () => {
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

  it('defaults to structured results while preserving explicit formats and text fallback', () => {
    expect(MAIN_AGENT_LENS_PROMPT).toContain('Honor explicit formats')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('even without a UI request')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('Read-only results qualify')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('Use text without a marker')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('final user-facing reply only')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('self-contained answer')
  })

  it('keeps single-submission actions separate from external confirmation', () => {
    const sidecar = buildSidecarSystemPrompt()
    expect(MAIN_AGENT_LENS_PROMPT).toContain('in one submission')
    expect(MAIN_AGENT_LENS_PROMPT).toContain('after tool verification')
    expect(sidecar).toContain('a single submit Button')
    expect(sidecar).toContain('create a fresh surface unless updateOnly is true')
  })

  it('allows read-only mixed views and preserves essential prose', () => {
    const sidecar = buildSidecarSystemPrompt()
    expect(sidecar).toMatch(/- auto: .*Stat.*Chart.*Table.*Tabs/)
    expect(sidecar).toContain('A read-only view needs no Button')
    expect(sidecar).toContain('"collapse" only when the surface covers the full answer')
    expect(sidecar).toMatch(/"passthrough".*sources.*caveats.*required conclusions/)
  })

  it('保留标签页中的段落、列表换行和来源链接', () => {
    const prompt = buildSidecarSystemPrompt()
    expect(prompt).toContain('vertical Stack of Text nodes')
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

  it('buildSidecarSystemPrompt documents all MVP components, catalogs, and validation functions', () => {
    const prompt = buildSidecarSystemPrompt()

    expect(prompt).toContain(BASIC_CATALOG_ID)
    expect(prompt).toContain(DATA_CATALOG_ID)

    for (const component of MVP_COMPONENT_NAMES) {
      expect(prompt).toContain(component)
    }

    for (const key of [
      'shouldRender',
      'createSurface',
      'updateDataModel',
      'updateComponents',
      '@catalogId',
      '@path',
      '@checks',
      'action.context',
      'and({values:',
      'or({values:',
      'not({value:',
      'Omit checks when none are needed',
      'Never nest a Card inside another Card',
      'attach "@checks" ONLY to the submit Button',
    ]) {
      expect(prompt).toContain(key)
    }
  })
})
