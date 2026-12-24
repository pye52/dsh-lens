import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LensCardSection } from '../src/client/mount.js'
import { LensButton, LensStat, LensTable, LensTabs, LensText } from '../src/client/catalog.js'
import { LensCallout, LensKeyValue, LensProgress, LensQuiz, LensSteps } from '../src/client/data-components.js'
import { InlineRichText } from '../src/client/richtext.js'
import { LensSkeleton } from '../src/client/skeleton.js'
import { LensActionCapsule, LensSurface } from '../src/client/surface.js'
import { submissionErrors } from '../src/client/validation.js'
import { collectHiddenPaths } from '../src/shared/functions.js'
import {
  buildOfficialThemeCss,
  buildThemeVariables,
  csvEscapeCell,
  LENS_THEME_PRESETS,
  parseNumericValue,
  splitNumberUnit,
} from '../src/client/theme.js'
import { describe, expect, it, vi } from 'vitest'
import type { AssistantBlock } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { displayBlocks } from '../src/client/blocks.js'
import { buildOfficialMessage, mountSurface } from '../src/client/official-adapter.js'
import { applyA2UIMessage, createEmptySurfaceState, SurfaceStore } from '../src/shared/reducer.js'
import { BASIC_CATALOG_ID, DATA_CATALOG_ID } from '../src/shared/types.js'

vi.mock('@deepseek-ai/dsh-client-ui-primitives/client', () => ({
  Switch: () => null,
  useMarkdownDelegate: () => undefined,
}))

it('keeps the original answer visible once while the sidecar runs', () => {
  const html = renderToStaticMarkup(createElement(LensCardSection, {
    lens: { turn: 1, step: 1, phase: 'streaming', hint: 'table' },
    originalText: 'Original answer',
    renderOriginal: hidden => hidden ? null : 'Original answer',
    onFollowup() {},
  }))
  expect(html.match(/Original answer/g)).toHaveLength(1)
  expect(html).not.toContain('<button')
})

it.each(['', '说明\n\n'])('主动标记触发时等待界面，保留原文时再展示内容 %s', intro => {
  const originalText = intro + '<!--ui:table-->\n<div>report</div><script>draw()</script>'
  const render = (phase: 'streaming' | 'settled') => renderToStaticMarkup(createElement(LensCardSection, {
    lens: { turn: 1, step: 15, phase, hint: 'table' },
    originalText,
    renderOriginal: hidden => hidden ? null : 'report source',
    onFollowup() {},
  }))
  const pending = render('streaming')
  expect(pending).toContain('dsh-lens-shimmer')
  expect(pending).not.toContain('report source')
  expect(render('settled')).toContain('report source')
})

it('collapses the original only after the view settles', () => {
  const override = { turn: 1, step: 1, mode: 'collapse' as const, leadText: 'Summary', originalCharCount: 15 }
  const html = renderToStaticMarkup(createElement(LensCardSection, {
    lens: { turn: 1, step: 1, phase: 'settled', override },
    originalText: 'Original answer',
    renderOriginal: hidden => hidden ? null : 'Original answer',
    onFollowup() {},
  }))
  expect(html).not.toContain('Original answer')
  expect(html).toContain('Summary')
  expect(html).toContain('<button')
})

it('正文保留列表换行和空行，允许长文件名折行', () => {
  const text = '1. 天气预报\n2. 降雨概率\n\n完整报告'
  const html = renderToStaticMarkup(createElement(LensText, {
    node: { id: 'report', component: 'Text', props: { text } },
    store: new SurfaceStore(),
    interactionLocked: false,
    renderChild: () => null,
    onTriggerAction() {},
  }))
  expect(html).toContain(text)
  expect(html).toContain('font-family:inherit')
  expect(html).toContain('font-size:13.5px')
  expect(html).toContain('font-weight:400')
  expect(html).toContain('line-height:1.55')
  expect(html).toContain('white-space:pre-wrap')
  expect(html).toContain('overflow-wrap:anywhere')
})

it('标签继承宿主字体，选中时只加粗不改变字号', () => {
  const html = renderToStaticMarkup(createElement(LensTabs, {
    node: {
      id: 'tabs', component: 'Tabs', children: ['travel', 'clothes'],
      props: { labels: ['出行', '穿衣'] },
    },
    store: new SurfaceStore(),
    interactionLocked: false,
    renderChild: () => null,
    onTriggerAction() {},
  }))
  expect(html.match(/font-family:inherit/g)).toHaveLength(2)
  expect(html.match(/font-size:13px/g)).toHaveLength(2)
  expect(html).toMatch(/font-weight:600[^>]*>出行/)
  expect(html).toMatch(/font-weight:500[^>]*>穿衣/)
})

it('折叠和展开只调整文字，保留宿主原始图片、文件块与推理内容', () => {
  const attachment = {
    attachmentId: 'ref', mediaType: 'image/png', bytes: 32, width: 2, height: 2,
  }
  const image = { kind: 'image', attachment } as AssistantBlock
  const file = { kind: 'other', block: { type: 'file', name: '表格.csv' } } as const
  const reasoning = { kind: 'reasoning', text: '分析' } as const
  const blocks: AssistantBlock[] = [
    reasoning, { kind: 'text', text: '<!--ui:' }, image, { kind: 'text', text: 'table-->\n正文' }, file,
  ]
  expect(displayBlocks(blocks, true)).toEqual([reasoning, image, file])
  expect(displayBlocks(blocks, false)).toEqual([reasoning, image, { kind: 'text', text: '正文' }, file])
  expect(blocks[1]).toEqual({ kind: 'text', text: '<!--ui:' })
})

it('跨块移除独立标记，保留围栏示例、说明和正文', () => {
  const intro = '说明\n```html\n<!--ui:form-->\n```\n'
  const blocks: AssistantBlock[] = [
    { kind: 'text', text: intro + '<!--ui:' },
    { kind: 'text', text: 'table-->\n正文' },
  ]
  expect(displayBlocks(blocks, false)).toEqual([
    { kind: 'text', text: intro }, { kind: 'text', text: '正文' },
  ])
})

it('官方消息处理器可同时加载布局、数据扩展和带校验的表单', () => {
  const state = createEmptySurfaceState()
  applyA2UIMessage(state, {
    createSurface: {
      surfaceId: 'order',
      catalogId: BASIC_CATALOG_ID,
      components: [
        { id: 'root', component: 'Card', children: ['tabs', 'fields'] },
        { id: 'tabs', component: 'Tabs', children: ['stat', 'chart', 'table'] },
        { id: 'stat', component: 'Stat', '@catalogId': DATA_CATALOG_ID },
        { id: 'table', component: 'Table', '@catalogId': DATA_CATALOG_ID },
        { id: 'chart', component: 'Chart', '@catalogId': DATA_CATALOG_ID },
        { id: 'fields', component: 'Stack', children: ['text', 'badge', 'line', 'name', 'size', 'items', 'qty', 'ok'] },
        { id: 'text', component: 'Text', props: { text: '确认订单' } },
        { id: 'badge', component: 'Badge', props: { label: '待确认' } },
        { id: 'line', component: 'Divider' },
        { id: 'name', component: 'TextField', props: { label: '姓名', value: { '@path': '/name' } } },
        {
          id: 'size', component: 'Select',
          props: { value: { '@path': '/size' }, options: [{ label: '小', value: 's' }] },
        },
        { id: 'items', component: 'CheckList', props: { items: { '@path': '/items' } } },
        { id: 'qty', component: 'Slider', props: { min: 1, max: 10, step: 1 } },
        {
          id: 'ok', component: 'Button', props: { label: '提交' },
          '@checks': [{
            condition: { '@call': 'required', args: { value: { '@path': '/name' } } },
            message: '请填写姓名',
          }],
          action: { event: 'submit', context: { name: { '@path': '/name' }, size: { '@path': '/size' } } },
        },
      ],
      dataModel: { name: '小李', size: 's', items: [{ label: '已确认', checked: true }] },
    },
  })
  const mounted = mountSurface({ state, renderExtension: () => null, fallback: null, onSubmit() {} })
  expect(mounted?.surface).toBeDefined()
  expect(state.dataModel.size).toBe('s')
  mounted?.processor.dispose()
})

describe('official-adapter 语义映射与防过度嵌套', () => {
  it('Card 标题、Text 变体、Badge 扩展、Button 变体与 Select 空值均正确映射并能挂载', () => {
    const state = createEmptySurfaceState()
    applyA2UIMessage(state, {
      createSurface: {
        surfaceId: 'styled',
        catalogId: BASIC_CATALOG_ID,
        components: [
          {
            id: 'root',
            component: 'Card',
            props: { title: '报名表单', subtitle: '填写基本信息' },
            children: ['heading', 'muted', 'badge', 'city', 'cancel'],
          },
          { id: 'heading', component: 'Text', props: { text: '分段标题', variant: 'h2' } },
          { id: 'muted', component: 'Text', props: { text: '辅助提示', variant: 'muted' } },
          { id: 'badge', component: 'Badge', props: { label: '推荐', tone: 'success' } },
          {
            id: 'city',
            component: 'Select',
            props: { label: '城市', value: { '@path': '/city' }, options: [{ label: '北京', value: 'bj' }] },
          },
          {
            id: 'cancel',
            component: 'Button',
            props: { label: '重置', variant: 'secondary' },
            action: { event: 'reset' },
          },
        ],
        dataModel: { city: '' },
      },
    })

    const built = buildOfficialMessage(state)
    expect(built).not.toBeNull()
    const byId = new Map(built!.message.createSurface.components.map((c) => [c.id, c]))

    expect(byId.get('root_title')).toMatchObject({
      component: 'CardHeader',
      '@catalogId': DATA_CATALOG_ID,
      title: '报名表单',
      subtitle: '填写基本信息',
    })
    expect(byId.get('heading')).toMatchObject({ component: 'StyledText', '@catalogId': DATA_CATALOG_ID })
    expect(byId.get('muted')).toMatchObject({ component: 'StyledText', '@catalogId': DATA_CATALOG_ID })
    expect(byId.get('badge')).toMatchObject({ component: 'Badge', '@catalogId': DATA_CATALOG_ID })
    expect(byId.get('cancel')).toMatchObject({ component: 'Button', variant: 'default' })
    expect(built!.message.createSurface.dataModel.city).toEqual([])

    const mounted = mountSurface({ state, renderExtension: () => null, fallback: null, onSubmit() {} })
    expect(mounted?.surface).toBeDefined()
    mounted?.processor.dispose()
  })

  it('压平单子 Card 与冗余竖向 Stack，并降级嵌套 Card', () => {
    const singleChildCard = createEmptySurfaceState('single')
    applyA2UIMessage(singleChildCard, {
      createSurface: {
        surfaceId: 'single',
        catalogId: BASIC_CATALOG_ID,
        components: [
          { id: 'root', component: 'Card', children: ['only'] },
          { id: 'only', component: 'Text', props: { text: '唯一文本' } },
        ],
      },
    })
    const singleBuilt = buildOfficialMessage(singleChildCard)!
    const singleById = new Map(singleBuilt.message.createSurface.components.map((c) => [c.id, c]))
    expect(singleById.get('root')).toEqual({ id: 'root', component: 'Card', child: 'only' })
    expect(singleById.has('root_body')).toBe(false)

    const nested = createEmptySurfaceState('nested')
    applyA2UIMessage(nested, {
      createSurface: {
        surfaceId: 'nested',
        catalogId: BASIC_CATALOG_ID,
        components: [
          { id: 'root', component: 'Card', children: ['wrap'] },
          { id: 'wrap', component: 'Stack', props: { direction: 'column' }, children: ['inner', 't1'] },
          { id: 'inner', component: 'Card', props: { title: '内层卡片' }, children: ['t2'] },
          { id: 't1', component: 'Text', props: { text: '外层文本' } },
          { id: 't2', component: 'Text', props: { text: '内层文本' } },
        ],
      },
    })
    const nestedBuilt = buildOfficialMessage(nested)!
    const nestedById = new Map(nestedBuilt.message.createSurface.components.map((c) => [c.id, c]))
    expect(nestedById.has('wrap')).toBe(false)
    expect(nestedById.get('root_body')).toMatchObject({ component: 'Column', children: ['inner', 't1'] })
    expect(nestedById.get('inner')).toMatchObject({ component: 'Column', children: ['inner_title', 't2'] })
    expect(nestedById.get('inner_title')).toMatchObject({ component: 'CardHeader', nested: true })

    const mounted = mountSurface({ state: nested, renderExtension: () => null, fallback: null, onSubmit() {} })
    expect(mounted?.surface).toBeDefined()
    mounted?.processor.dispose()
  })
})

describe('theme, richtext, skeleton & upgraded components', () => {
  it('separates number and unit cleanly while keeping multi-number strings intact', () => {
    expect(splitNumberUnit('¥12,430')).toEqual({ prefix: '¥', number: '12,430', suffix: '' })
    expect(splitNumberUnit('99.4%')).toEqual({ prefix: '', number: '99.4', suffix: '%' })
    expect(splitNumberUnit('2026-10')).toEqual({ prefix: '', number: '2026-10', suffix: '' })
    expect(splitNumberUnit('3/5')).toEqual({ prefix: '', number: '3/5', suffix: '' })
  })

  it('escapes formula injection in CSV while keeping signed numbers intact', () => {
    expect(csvEscapeCell('=CMD|calc')).toBe(`"'=CMD|calc"`)
    expect(csvEscapeCell('+foo')).toBe(`"'+foo"`)
    expect(csvEscapeCell('-12.5%')).toBe('"-12.5%"')
    expect(csvEscapeCell('+3.4%')).toBe('"+3.4%"')
    expect(parseNumericValue('¥1.2万')).toBe(12000)
    expect(parseNumericValue('1,280')).toBe(1280)
  })

  it('renders safe inline Markdown and blocks javascript: URLs', () => {
    const html = renderToStaticMarkup(
      createElement(InlineRichText, {
        text: '**bold** `code` ==mark== [ok](https://example.com) [bad](javascript:alert(1))',
      }),
    )
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<code')
    expect(html).toContain('<mark')
    expect(html).toContain('href="https://example.com"')
    expect(html).not.toContain('javascript:')
  })

  it('renders hint-aware skeleton shapes with shimmer and pulse animations', () => {
    const tableSkeleton = renderToStaticMarkup(createElement(LensSkeleton, { hint: 'table' }))
    expect(tableSkeleton).toContain('data-lens-skeleton="table"')
    expect(tableSkeleton).toContain('@keyframes dsh-lens-shimmer')
    expect(tableSkeleton).toContain('@keyframes dsh-lens-pulse')
    expect(tableSkeleton).toContain('class="dsh-lens-shimmer"')
    expect(tableSkeleton).toContain('class="dsh-lens-status-dot"')
    expect(tableSkeleton).toContain('prefers-reduced-motion: reduce')
    expect(renderToStaticMarkup(createElement(LensSkeleton, { hint: 'chart' }))).toContain('data-lens-skeleton="chart"')
  })

  it('decouples theme presets with oxide default and supports custom accentColor', () => {
    expect(Object.keys(LENS_THEME_PRESETS).sort()).toEqual(['blue', 'neutral', 'oxide'])
    const defaultVars = buildThemeVariables()
    expect(defaultVars['--lens-primary']).toContain('#ff6b35')
    expect(defaultVars['--lens-primary']).toContain('#ff8a4a')
    expect(defaultVars['--lens-primary']).toContain('--brand')

    const customVars = buildThemeVariables('oxide', '#10b981')
    expect(customVars['--lens-primary']).toBe('#10b981')
    expect(customVars['--lens-chart-1']).toBe('#10b981')

    const css = buildOfficialThemeCss('oxide')
    expect(css).toContain('--a2ui-color-primary: var(--lens-primary);')
    expect(css).toContain('--a2ui-card-box-shadow: none;')
    expect(css).toContain('--lens-primary:')
  })

  it('renders upgraded Stat (hero + sparkline), Table (types + total), and new data components', () => {
    const statHtml = renderToStaticMarkup(createElement(LensStat, {
      node: {
        id: 's1', component: 'Stat', label: 'Revenue', value: '$12,400', delta: '+12.4%', size: 'hero', spark: [10, 20, 15, 30],
      },
      store: new SurfaceStore(),
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(statHtml).toContain('data-lens-stat="hero"')
    expect(statHtml).toContain('<polyline')
    expect(statHtml).toContain('tabular-nums')

    const tableHtml = renderToStaticMarkup(createElement(LensTable, {
      node: {
        id: 't1', component: 'Table', filterable: true, total: true,
        columns: [
          { key: 'name', label: 'Name' },
          { key: 'rev', label: 'Rev', type: 'num' },
          { key: 'wow', label: 'WoW', type: 'delta' },
          { key: 'pct', label: 'SLA', type: 'bar' },
        ],
        rows: [
          { name: 'A', rev: '1,200', wow: '+5%', pct: 90 },
          { name: 'B', rev: '800', wow: '-2%', pct: 70 },
        ],
      },
      store: new SurfaceStore('s-tbl'),
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(tableHtml).toContain('type="search"')
    expect(tableHtml).toContain('2,000')
    expect(tableHtml).toContain('+5%')
    expect(tableHtml).toContain('width:90%')

    const calloutHtml = renderToStaticMarkup(createElement(LensCallout, { title: 'Note', content: '**ok**', tone: 'warn' }))
    expect(calloutHtml).toContain('<strong>ok</strong>')
    expect(calloutHtml).not.toContain('border-left:3px')
    expect(calloutHtml).toContain('border:1px solid var(--lens-border')
    expect(renderToStaticMarkup(createElement(LensProgress, { value: 60, variant: 'ring', label: 'Quota' }))).toContain('60%')
    expect(renderToStaticMarkup(createElement(LensSteps, { items: [{ label: 'Step 1', status: 'done' }] }))).toContain('✓')
    expect(renderToStaticMarkup(createElement(LensKeyValue, { items: [{ label: 'Plan', value: 'Pro' }] }))).toContain('Pro')
    expect(renderToStaticMarkup(createElement(LensQuiz, {
      surfaceId: 's-q', nodeId: 'q1', question: '2+2?', options: ['3', '4'], answer: 1,
    }))).toContain('2+2?')
  })

  it('disables Button honestly when no action is provided and honors @when visibility', () => {
    const btnHtml = renderToStaticMarkup(createElement(LensButton, {
      node: { id: 'b', component: 'Button', label: 'No-op' },
      store: new SurfaceStore(),
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(btnHtml).toContain('disabled=""')

    const state = createEmptySurfaceState('when-test')
    applyA2UIMessage(state, {
      createSurface: {
        surfaceId: 'when-test',
        catalogId: BASIC_CATALOG_ID,
        dataModel: { show: false },
        components: [
          { id: 'root', component: 'Column', children: ['hidden', 'shown'] },
          { id: 'hidden', component: 'Text', text: 'SECRET_NODE', '@when': { field: '/show', op: 'eq', value: true } },
          { id: 'shown', component: 'Text', text: 'VISIBLE_NODE', '@when': { field: '/show', op: 'eq', value: false } },
        ],
      },
    })
    state.final = true
    const surfaceHtml = renderToStaticMarkup(createElement(LensSurface, { store: new SurfaceStore(state), onAction() {} }))
    expect(surfaceHtml).not.toContain('SECRET_NODE')
    expect(surfaceHtml).toContain('VISIBLE_NODE')
  })

  it('mounts @when nodes via ConditionalGate in official-shadow and skips hidden checks', () => {
    const state = createEmptySurfaceState('when-official')
    applyA2UIMessage(state, {
      createSurface: {
        surfaceId: 'when-official',
        catalogId: BASIC_CATALOG_ID,
        dataModel: { plan: 'free', company: '' },
        components: [
          { id: 'root', component: 'Column', children: ['company_field'] },
          {
            id: 'company_field',
            component: 'TextField',
            label: 'Company',
            value: { '@path': '/company' },
            '@when': { field: '/plan', op: 'eq', value: 'enterprise' },
          },
        ],
      },
    })
    state.final = true

    const mounted = mountSurface({ state, renderExtension: () => null, fallback: null, onSubmit() {} })
    expect(mounted?.surface).toBeDefined()
    mounted!.processor.dispose()

    const hidden = collectHiddenPaths(state, { plan: 'free', company: '' })
    expect(hidden.has('/company')).toBe(true)

    const checks = [
      { condition: { '@call': 'required', args: { value: { '@path': '/company' } } }, message: 'Company required' },
    ]
    expect(submissionErrors(checks, { plan: 'free', company: '' }, 'Invalid', hidden)).toEqual([])
    expect(submissionErrors(checks, { plan: 'enterprise', company: '' }, 'Invalid', new Set())).toEqual(['Company required'])
  })

  it('keeps shimmer keyframes active during partial streaming and uses drafting copy while main streams', () => {
    const state = createEmptySurfaceState('streaming-kf')
    applyA2UIMessage(state, {
      createSurface: {
        surfaceId: 'streaming-kf',
        catalogId: BASIC_CATALOG_ID,
        components: [{ id: 'root', component: 'Column', children: ['pending_child'] }],
      },
    })
    state.final = false
    const streamingHtml = renderToStaticMarkup(
      createElement(LensSurface, { store: new SurfaceStore(state), renderer: 'native-light', onAction() {} }),
    )
    expect(streamingHtml).toContain('@keyframes dsh-lens-shimmer')
    expect(streamingHtml).toContain('class="dsh-lens-shimmer"')
    expect(streamingHtml).toContain('class="dsh-lens-status-dot"')

    const draftingHtml = renderToStaticMarkup(
      createElement(LensSurface, { store: new SurfaceStore(), mainStreaming: true, onAction() {} }),
    )
    expect(draftingHtml).toMatch(/正在整理回复内容…|Drafting response…/)
  })

  it('uses decoupled --lens-* variables in outer shell instead of --dsw-alias-* fallbacks', () => {
    const capsuleHtml = renderToStaticMarkup(createElement(LensActionCapsule, { rawText: '[A2UI Action] Submit' }))
    expect(capsuleHtml).toContain('var(--lens-')
    expect(capsuleHtml).not.toContain('--dsw-alias-')

    const cardHtml = renderToStaticMarkup(createElement(LensCardSection, {
      lens: {
        turn: 1,
        step: 1,
        phase: 'settled',
        theme: 'oxide',
        override: { turn: 1, step: 1, mode: 'collapse', leadText: 'Done', originalCharCount: 10 },
      },
      originalText: '0123456789',
      renderOriginal: () => null,
      onFollowup: async () => true,
    }))
    expect(cardHtml).toContain('--lens-primary:')
    expect(cardHtml).not.toContain('--dsw-alias-')
  })
})
