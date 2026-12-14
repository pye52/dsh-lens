import { describe, expect, it, vi } from 'vitest'
import {
  createLensLocaleBridge,
  createLensTranslator,
  LENS_DICTIONARIES,
  resolveFallbackLocale,
  SUPPORTED_LOCALES,
  type LensLocaleKey,
} from '../src/client/locale.js'
import { buildOfficialMessage } from '../src/client/official-adapter.js'
import { formatActionUserMessage } from '../src/client/surface.js'
import { applyA2UIMessage, createEmptySurfaceState } from '../src/shared/reducer.js'
import { BASIC_CATALOG_ID } from '../src/shared/types.js'

function extractPlaceholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
}

describe('client i18n', () => {
  it('all 8 supported locales define non-empty values and matching placeholders for every key', () => {
    expect(SUPPORTED_LOCALES).toEqual(['zh', 'en', 'ja', 'es', 'fr', 'de', 'ru', 'pt'])
    const keys = Object.keys(LENS_DICTIONARIES.zh) as LensLocaleKey[]
    expect(keys.length).toBeGreaterThan(0)

    for (const key of keys) {
      const expectedPlaceholders = extractPlaceholders(LENS_DICTIONARIES.zh[key])
      for (const locale of SUPPORTED_LOCALES) {
        const value = LENS_DICTIONARIES[locale][key]
        expect(typeof value).toBe('string')
        expect(value.trim().length).toBeGreaterThan(0)
        expect(extractPlaceholders(value)).toEqual(expectedPlaceholders)
      }
    }
  })

  it('resolveFallbackLocale normalizes region tags and createLensTranslator interpolates params', () => {
    expect(resolveFallbackLocale('zh-CN')).toBe('zh')
    expect(resolveFallbackLocale('en-US')).toBe('en')
    expect(resolveFallbackLocale('ja-JP')).toBe('ja')
    expect(resolveFallbackLocale('pt_BR')).toBe('pt')
    expect(resolveFallbackLocale('ko-KR')).toBe('en')

    const enT = createLensTranslator('en')
    expect(enT('card.showOriginal', { count: 42 })).toBe('Show original (42 chars)')
    expect(enT('surface.submitted', { summary: 'Save' })).toBe('✓ Submitted: Save')
    expect(enT('surface.summaryWithContext', { label: 'Submit', pairs: 'a=1' })).toBe('Submit (a=1)')
    expect(enT('tabs.defaultLabel', { index: 2 })).toBe('Tab 2')

    const jaT = createLensTranslator('ja')
    expect(jaT('card.showOriginal', { count: 10 })).toBe('元の返信を表示（10 文字）')
  })

  it('createLensLocaleBridge notifies subscribers on host translator swap and reset', () => {
    const bridge = createLensLocaleBridge()
    const listener = vi.fn()
    const unsub = bridge.subscribe(listener)

    const initial = bridge.getSnapshot()
    expect(initial.revision).toBe(0)

    const frT = createLensTranslator('fr')
    bridge.setTranslator(frT)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(bridge.getSnapshot().revision).toBe(1)
    expect(bridge.getSnapshot().t('button.defaultLabel')).toBe('Confirmer')

    bridge.resetToFallback()
    expect(listener).toHaveBeenCalledTimes(2)
    expect(bridge.getSnapshot().revision).toBe(2)

    unsub()
  })

  it('buildOfficialMessage honors defaultButtonLabel and formatActionUserMessage preserves [A2UI Action]', () => {
    const state = createEmptySurfaceState('btn-test')
    applyA2UIMessage(state, {
      createSurface: {
        surfaceId: 'btn-test',
        catalogId: BASIC_CATALOG_ID,
        components: [
          { id: 'root', component: 'Button', action: { event: 'submit' } },
        ],
      },
    })

    const enBuilt = buildOfficialMessage(state, 'Confirm')!
    const zhBuilt = buildOfficialMessage(state, '确认')!
    expect(enBuilt.message.createSurface.components.find((c) => c.id === 'root_label')?.text).toBe('Confirm')
    expect(zhBuilt.message.createSurface.components.find((c) => c.id === 'root_label')?.text).toBe('确认')

    const formatted = formatActionUserMessage({
      surfaceId: 'btn-test',
      action: 'submit',
      sourceComponentId: 'root',
      timestamp: '2026-12-14T00:00:00.000Z',
      summary: 'Confirm',
      context: {},
    })
    expect(formatted.startsWith('[A2UI Action] ')).toBe(true)
  })
})
