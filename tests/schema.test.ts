import { describe, expect, it } from 'vitest'
import {
  findUiHint,
  getByJsonPointer,
  isPotentialUiHintPrefix,
  parseComponentsWithDiagnostics,
  parseUiHintPrefix,
  setByJsonPointer,
  stripUiHintPrefix,
  validateA2UIMessage,
  validateComponentNode,
  validateLensDisplayOverrideEvent,
  validateLensStatusEvent,
  validateLensSurfaceEvent,
} from '../src/shared/schema.js'
import { BASIC_CATALOG_ID, DATA_CATALOG_ID, MVP_CATALOG_ID } from '../src/shared/types.js'

describe('schema & hint helpers', () => {
  it.each(['```', '~~~'])('只在匹配的 %s 围栏结束后识别独立标记', fence => {
    const opening = fence + fence[0]
    const sample = opening + 'md\r\n' + fence + '\r\n<!--ui:form-->\r\n'
    expect(findUiHint(sample)).toBeNull()
    const intro = sample + opening + '\r\n'
    const text = intro + '  <!--UI:chart-->  \r\n正文'
    expect(findUiHint(text)).toEqual({ hint: 'chart', start: intro.length, end: text.indexOf('正文') })
  })

  it('组件标识符遵循跨端统一的 Unicode 规则', () => {
    const text = { component: 'Text', text: '标题' }
    for (const id of ['_title', '标题2']) {
      expect(validateComponentNode({ ...text, id })).not.toBeNull()
    }
    for (const id of ['2title', 'my-title', 'a.b']) {
      expect(validateComponentNode({ ...text, id })).toBeNull()
    }
  })

  it('子组件列表和模板使用相同的标识符规则', () => {
    const root = { id: 'root', component: 'Column' }
    const children = ['标题2', 'bad-id']
    expect(validateComponentNode({ ...root, children })?.children).toEqual(['标题2'])
    const template = { componentId: 'bad-id', path: '/items' }
    expect(validateComponentNode({ ...root, children: template })?.children).toBeUndefined()
  })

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

  it('rejects obscured TextField inputs for privacy compliance', () => {
    expect(validateComponentNode({ id: 'pw', component: 'TextField', variant: 'obscured' })).toBeNull()
    expect(validateComponentNode({ id: 'pw', component: 'TextField', props: { variant: 'obscured' } })).toBeNull()
    const diag = parseComponentsWithDiagnostics([{ id: 'pw', component: 'TextField', variant: 'obscured' }])
    expect(diag.fatal).toBe(true)
    expect(diag.dropped[0].reason).toBe('forbidden_obscured_input')
  })

  it('normalizes tone and chart kind aliases and accepts new data components', () => {
    const callout = validateComponentNode({
      id: 'c1', component: 'Callout', '@catalogId': DATA_CATALOG_ID, content: 'Heads up', tone: 'warning',
    })
    expect(callout?.tone).toBe('warn')

    const chart = validateComponentNode({
      id: 'ch1', component: 'Chart', '@catalogId': DATA_CATALOG_ID, kind: 'doughnut', data: [{ label: 'A', value: 1 }],
    })
    expect(chart?.kind).toBe('donut')

    expect(validateComponentNode({ id: 'p1', component: 'Progress', value: 40, variant: 'ring' })).not.toBeNull()
    expect(validateComponentNode({ id: 's1', component: 'Steps', items: [{ label: 'One', status: 'done' }] })).not.toBeNull()
    expect(validateComponentNode({ id: 'k1', component: 'KeyValue', items: [{ label: 'A', value: '1' }] })).not.toBeNull()
    expect(validateComponentNode({ id: 'q1', component: 'Quiz', question: 'Q?', options: ['A', 'B'], answer: 0 })).not.toBeNull()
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
