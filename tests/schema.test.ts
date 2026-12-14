import { describe, expect, it } from 'vitest'
import {
  getByJsonPointer,
  isPotentialUiHintPrefix,
  parseUiHintPrefix,
  setByJsonPointer,
  stripUiHintPrefix,
  validateA2UIMessage,
  validateLensDisplayOverrideEvent,
  validateLensStatusEvent,
  validateLensSurfaceEvent,
} from '../src/shared/schema.js'
import { BASIC_CATALOG_ID, DATA_CATALOG_ID, MVP_CATALOG_ID } from '../src/shared/types.js'

describe('schema & hint helpers', () => {
  it('保留基础目录和数据目录，过滤未注册目录及无效的操作绑定', () => {
    const root = { id: 'root', component: 'Card', children: ['table'] }
    const table = { id: 'table', component: 'Table', '@catalogId': DATA_CATALOG_ID }
    const invalid = { event: 'submit', context: { value: { '@path': 'bad' } } }
    const components = [
      root, table,
      { id: 'unknown', component: 'Table', '@catalogId': 'unknown' },
      { id: 'submit', component: 'Button', action: invalid },
    ]
    const createSurface = { surfaceId: 's', catalogId: BASIC_CATALOG_ID, components }
    expect(validateA2UIMessage({ createSurface })).toStrictEqual({
      version: '1.0',
      createSurface: { ...createSurface, root: 'root', components: [root, table] },
    })
    const overflow = { ...createSurface, components: Array(129).fill(root) }
    expect(validateA2UIMessage({ createSurface: overflow })).toBeNull()
  })

  it('支持转义键名，越界数组读取返回空值', () => {
    const model = { 'a/b': { '~c': ['x'] } }
    expect(getByJsonPointer(model, '/a~1b/~0c/0')).toBe('x')
    expect(getByJsonPointer(model, '/a~1b/~0c/1')).toBeUndefined()
    expect(setByJsonPointer(model, '/a~1b/~0c/0', 'y')).toEqual({ 'a/b': { '~c': ['y'] } })
  })

  it('parses and strips valid <!--ui:...--> headers', () => {
    const parsed = parseUiHintPrefix('  <!--ui:table-->\n| A | B |')
    expect(parsed).toEqual({ hint: 'table', rest: '| A | B |' })
    expect(stripUiHintPrefix('<!--ui:chart-->\nHello')).toBe('Hello')
    expect(parseUiHintPrefix('Normal reply')).toBeNull()
  })

  it('detects potential probing prefixes without blocking ordinary text', () => {
    expect(isPotentialUiHintPrefix('H', 24)).toBe(false)
    expect(isPotentialUiHintPrefix('  你好', 24)).toBe(false)
    expect(isPotentialUiHintPrefix('<', 24)).toBe(true)
    expect(isPotentialUiHintPrefix('<!--ui:tab', 24)).toBe(true)
    expect(isPotentialUiHintPrefix('<!--ui:table-->', 24)).toBe(true)
    expect(isPotentialUiHintPrefix('<div>html</div>', 24)).toBe(false)
    expect(isPotentialUiHintPrefix('<!--ui:this-is-way-too-long-tag', 24)).toBe(false)
  })

  it('validates allowed MVP components and drops unknown ones', () => {
    const valid = validateA2UIMessage({
      createSurface: {
        surfaceId: 's1',
        catalogId: MVP_CATALOG_ID,
        root: 'root',
        components: [
          { id: 'root', component: 'Card', children: ['t1'] },
          { id: 't1', component: 'Text', props: { text: 'ok' } },
          { id: 'bad', component: 'ScriptTag', props: {} },
        ],
      },
    })
    expect(valid).not.toBeNull()
    if (valid && 'createSurface' in valid) {
      expect(valid.createSurface.components?.map((c) => c.id)).toEqual(['root', 't1'])
    }
  })

  it('resolves and mutates RFC 6901 JSON pointers immutably', () => {
    const orig = { form: { plan: 'basic', items: ['a', 'b'] } }
    const next = setByJsonPointer(orig, '/form/plan', 'pro')
    expect(getByJsonPointer(orig, '/form/plan')).toBe('basic')
    expect(getByJsonPointer(next, '/form/plan')).toBe('pro')
    expect(getByJsonPointer(next, '/form/items/1')).toBe('b')
  })

  it('validates durable plugin:dsh-lens/* record payloads', () => {
    expect(
      validateLensStatusEvent({ turn: 1, step: 1, phase: 'streaming', hint: 'table' }),
    ).toEqual({ turn: 1, step: 1, phase: 'streaming', hint: 'table' })
    expect(validateLensStatusEvent({ turn: -1, step: 1, phase: 'streaming' })).toBeNull()
    expect(
      validateLensDisplayOverrideEvent({
        turn: 1,
        step: 1,
        mode: 'collapse',
        leadText: '摘要',
        originalCharCount: 250,
      }),
    ).toMatchObject({ mode: 'collapse', leadText: '摘要', originalCharCount: 250 })
    expect(
      validateLensSurfaceEvent({
        turn: 1,
        step: 1,
        surfaceId: 's1',
        messages: [],
        final: true,
      }),
    ).toMatchObject({ surfaceId: 's1', final: true })
  })
})
