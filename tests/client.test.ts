import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LensCardSection } from '../src/client/mount.js'
import { LensButton, LensDateTimeInput, LensSlider, LensStat, LensTable, LensTabs, LensText } from '../src/client/catalog.js'
import {
  buildCalendarCells,
  formatDisplayDate,
  isDateDisabled,
  normalizeDateTimePart,
  parseIsoDate,
} from '../src/client/date-picker.js'
import { LensCallout, LensKeyValue, LensProgress, LensQuiz, LensSteps } from '../src/client/data-components.js'
import { InlineRichText, RichMarkdownText } from '../src/client/richtext.js'
import { LensSkeleton } from '../src/client/skeleton.js'
import { LensActionCapsule, LensSurface } from '../src/client/surface.js'
import { submissionErrors } from '../src/client/validation.js'
import { collectHiddenPaths } from '../src/shared/functions.js'
import {
  buildOfficialThemeCss,
  buildThemeVariables,
  csvEscapeCell,
  formatStatNumber,
  LENS_INTERACTION_CSS,
  LENS_THEME_PRESETS,
  parseNumericValue,
  splitNumberUnit,
} from '../src/client/theme.js'
import { describe, expect, it, vi } from 'vitest'
import type { AssistantBlock } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { displayBlocks } from '../src/client/blocks.js'
import { buildOfficialMessage, createLensBasicCatalog, mountSurface } from '../src/client/official-adapter.js'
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
    expect(tableHtml).toContain('class="lens-table-th"')
    expect(tableHtml).toContain('class="lens-table-row"')
    expect(tableHtml).toContain('var(--lens-well')
    expect(tableHtml).toContain('width:0;min-width:100%;overflow-x:auto')

    const formattedTableHtml = renderToStaticMarkup(createElement(LensTable, {
      node: {
        id: 't_fmt',
        component: 'Table',
        columns: [
          { key: 'svc', label: '服务' },
          { key: 'qps', label: 'QPS', type: 'num' },
        ],
        rows: [{ svc: 'user-service', qps: 1240 }],
      },
      store: new SurfaceStore('s-fmt'),
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(formattedTableHtml).toContain('1,240')

    const emptyTableHtml = renderToStaticMarkup(createElement(LensTable, {
      node: {
        id: 't_empty',
        component: 'Table',
        columns: [{ key: 'svc', label: '服务' }],
        rows: [],
      },
      store: new SurfaceStore('s-empty'),
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(emptyTableHtml).toMatch(/无匹配结果|No matching rows/)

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

  it('keeps stripped live prose visible and shows compact drafting status while main model streams', () => {
    const html = renderToStaticMarkup(createElement(LensCardSection, {
      lens: { turn: 1, step: 1, phase: 'streaming', hint: 'table' },
      originalText: '<!--ui:table-->\n实时流式内容',
      mainStreaming: true,
      renderOriginal: hidden => hidden ? null : '实时流式内容',
      onFollowup() {},
    }))
    expect(html).toContain('实时流式内容')
    expect(html).toContain('data-lens-drafting="true"')
    expect(html).toMatch(/正在整理回复内容…|Drafting response…/)
    expect(html).not.toContain('data-lens-skeleton=')
  })

  it('evaluates nested calc+formatCurrency in LensStat without [object Object] or vertical flex stretch', () => {
    const state = createEmptySurfaceState('stat-calc')
    applyA2UIMessage(state, {
      createSurface: {
        surfaceId: 'stat-calc',
        catalogId: BASIC_CATALOG_ID,
        dataModel: { price: 135, qty: 24 },
        components: [{ id: 'root', component: 'Text', text: 'ok' }],
      },
    })
    const statHtml = renderToStaticMarkup(createElement(LensStat, {
      node: {
        id: 'total',
        component: 'Stat',
        label: '原价总额',
        value: {
          '@call': 'formatCurrency',
          args: {
            currency: 'USD',
            decimals: 0,
            value: { '@call': 'calc', args: { expr: 'price*qty', price: { '@path': '/price' }, qty: { '@path': '/qty' } } },
          },
        },
      },
      store: new SurfaceStore(state),
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(statHtml).toContain('3,240')
    expect(statHtml).not.toContain('[object Object]')
    expect(statHtml).not.toContain('flex:1 1 140px')

    expect(formatStatNumber(972.0000000000001)).toBe('972')
    expect(formatStatNumber(11664.000000000002)).toBe('11,664')
    expect(formatStatNumber(100 / 3)).toBe('33.33')
    expect(formatStatNumber(0.0025)).toBe('0.0025')

    const rawCalcHtml = renderToStaticMarkup(createElement(LensStat, {
      node: {
        id: 'annual',
        component: 'Stat',
        label: '年度总价',
        value: { '@call': 'calc', args: { expr: '120*10*(1-19/100)*12' } },
      },
      store: new SurfaceStore(state),
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(rawCalcHtml).toContain('11,664')
    expect(rawCalcHtml).not.toContain('000000000002')
  })

  it('renders block-level headings in RichMarkdownText and maps concrete slider thumb colors', () => {
    const headingHtml = renderToStaticMarkup(
      createElement(RichMarkdownText, { markdown: '# 估算器\n## 结果' }),
    )
    expect(headingHtml).toContain('估算器')
    expect(headingHtml).toContain('结果')
    expect(headingHtml).not.toContain('# 估算器')
    expect(headingHtml).not.toContain('## 结果')

    const css = buildOfficialThemeCss('oxide')
    expect(css).toContain('--a2ui-slider-thumb-color: #ff6b35;')
    expect(css).toContain('--a2ui-slider-track-color: transparent;')
    expect(css).toContain('.lens a2ui-basic-row:has([data-lens-stat])')
  })

  it('enforces H2/H3/caption hierarchy, silver-gray unsigned stat deltas, step connectors, and interaction CSS', () => {
    const store = new SurfaceStore()
    const h2Html = renderToStaticMarkup(createElement(LensText, {
      node: { id: 'h', component: 'Text', variant: 'h2', text: 'Q4 发布检查' },
      store,
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(h2Html).toContain('font-size:18px')
    expect(h2Html).toContain('font-weight:600')

    const h3Html = renderToStaticMarkup(createElement(LensText, {
      node: { id: 'sub', component: 'Text', variant: 'h3', text: '进度概览' },
      store,
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(h3Html).toContain('font-size:14.5px')

    const captionHtml = renderToStaticMarkup(createElement(LensText, {
      node: { id: 'cap', component: 'Text', variant: 'caption', text: '次要说明' },
      store,
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(captionHtml).toContain('var(--lens-muted')
    expect(captionHtml).toContain('font-style:normal')

    const unsignedStat = renderToStaticMarkup(createElement(LensStat, {
      node: { id: 's_u', component: 'Stat', label: '发布完成率', value: '85%', delta: '剩余 15% 未完成' },
      store,
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(unsignedStat).toContain('color:var(--lens-muted')

    const stepsHtml = renderToStaticMarkup(createElement(LensSteps, {
      items: [
        { label: '构建与打包', status: 'done' },
        { label: '预发验证', status: 'current' },
        { label: '灰度发布', status: 'todo' },
      ],
    }))
    expect(stepsHtml).toContain('border-radius:12px')
    expect(stepsHtml).toContain('data-lens-step-connector="true"')
    expect(stepsHtml).toContain('lens-step-current-badge')
    expect(stepsHtml).toContain('lens-step-row')
    expect(stepsHtml).toMatch(/已完成|Done/)
    expect(stepsHtml).toMatch(/进行中|In progress/)
    expect(stepsHtml).toMatch(/待开始|Pending/)

    const calloutHtml = renderToStaticMarkup(createElement(LensCallout, {
      title: '负载测试风险提醒',
      content: '第一段说明\n\n第二段说明',
      tone: 'warn',
    }))
    expect(calloutHtml.match(/<div><span/g)?.length).toBeGreaterThanOrEqual(2)

    const css = buildOfficialThemeCss('oxide')
    expect(LENS_INTERACTION_CSS).toContain(':hover')
    expect(LENS_INTERACTION_CSS).toContain(':active')
    expect(LENS_INTERACTION_CSS).toContain('scale(0.9')
    expect(LENS_INTERACTION_CSS).toContain('lens-fade-in')
    expect(LENS_INTERACTION_CSS).toContain('lens-modal-in')
    expect(LENS_INTERACTION_CSS).toContain('prefers-reduced-motion: reduce')
    expect(LENS_INTERACTION_CSS).toContain('.lens-range')
    expect(LENS_INTERACTION_CSS).toContain('.lens-checkbox-box')
    expect(LENS_INTERACTION_CSS).toContain('lens-check-pop')
    expect(css).toContain('--a2ui-line-height-body: 1.72;')
  })

  it('overrides official basic components with unified React views and auto-grids consecutive Stat cards', () => {
    const catalog = createLensBasicCatalog()
    for (const name of ['Text', 'Slider', 'Button', 'TextField', 'CheckBox', 'ChoicePicker', 'Tabs', 'Modal', 'DateTimeInput']) {
      const comp = catalog.components.get(name)
      expect(comp, `missing ${name}`).toBeDefined()
      expect(typeof (comp as { view?: unknown }).view, `${name} should use React view`).toBe('function')
    }

    const sliderHtml = renderToStaticMarkup(createElement(LensSlider, {
      node: { id: 'sl', component: 'Slider', label: '席位数', min: 0, max: 100, value: { '@path': '/seats' } },
      store: new SurfaceStore(createEmptySurfaceState('sl-s')),
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(sliderHtml).toContain('class="lens-range"')
    expect(sliderHtml).toContain('--lens-slider-pct:')

    const state = createEmptySurfaceState('auto-stat-grid')
    applyA2UIMessage(state, {
      createSurface: {
        surfaceId: 'auto-stat-grid',
        catalogId: BASIC_CATALOG_ID,
        dataModel: {},
        components: [
          { id: 'root', component: 'Column', children: ['title', 's1', 's2', 's3', 's4', 'note'] },
          { id: 'title', component: 'Text', variant: 'h2', text: '估算结果' },
          { id: 's1', component: 'Stat', '@catalogId': DATA_CATALOG_ID, label: 'A', value: '1' },
          { id: 's2', component: 'Stat', '@catalogId': DATA_CATALOG_ID, label: 'B', value: '2' },
          { id: 's3', component: 'Stat', '@catalogId': DATA_CATALOG_ID, label: 'C', value: '3' },
          { id: 's4', component: 'Stat', '@catalogId': DATA_CATALOG_ID, label: 'D', value: '4' },
          { id: 'note', component: 'Text', variant: 'caption', text: '说明文字' },
        ],
      },
    })
    state.final = true
    const mounted = mountSurface({ state, renderExtension: () => null, fallback: null, onSubmit() {} })
    expect(mounted?.surface).toBeDefined()
    const rootNode = mounted!.surface.componentsModel.get('root')
    expect(rootNode?.properties.children).toEqual(['title', 'root__stat_row_0', 'note'])
    const rowNode = mounted!.surface.componentsModel.get('root__stat_row_0')
    expect(rowNode?.type).toBe('Row')
    expect(rowNode?.properties.children).toEqual(['s1', 's2', 's3', 's4'])
    mounted!.processor.dispose()
  })

  it('renders custom clickable date picker and handles ISO date helpers', () => {
    expect(normalizeDateTimePart('2026-12-11T09:30:45Z', 'date')).toBe('2026-12-11')
    expect(normalizeDateTimePart('2026-12-11T09:30:45+08:00', 'time')).toBe('09:30')
    expect(parseIsoDate('2026-12-11')).toEqual({ year: 2026, month: 11, day: 11 })
    expect(parseIsoDate('2026-02-30')).toBeNull()
    expect(formatDisplayDate('2026-12-11')).toBe('2026/12/11')
    expect(isDateDisabled('2026-12-10', '2026-12-11', '2026-12-20')).toBe(true)
    expect(isDateDisabled('2026-12-11', '2026-12-11', '2026-12-20')).toBe(false)
    expect(isDateDisabled('2026-12-21', '2026-12-11', '2026-12-20')).toBe(true)

    const cells = buildCalendarCells(2026, 11, '2026-12-24')
    expect(cells).toHaveLength(42)
    expect(cells.find(c => c.iso === '2026-12-24')?.isToday).toBe(true)
    expect(cells.find(c => c.iso === '2026-11-30')?.inCurrentMonth).toBe(false)
    expect(cells.find(c => c.iso === '2026-12-01')?.inCurrentMonth).toBe(true)

    const state = createEmptySurfaceState('date-test')
    applyA2UIMessage(state, {
      createSurface: {
        surfaceId: 'date-test',
        catalogId: BASIC_CATALOG_ID,
        components: [
          {
            id: 'launch',
            component: 'DateTimeInput',
            label: '预计上线日期（必填）',
            enableDate: true,
            enableTime: false,
            value: { '@path': '/launchDate' },
          },
        ],
        dataModel: { launchDate: '2026-12-11' },
      },
    })

    const html = renderToStaticMarkup(createElement(LensDateTimeInput, {
      node: state.components.get('launch')!,
      store: new SurfaceStore(state),
      interactionLocked: false,
      renderChild: () => null,
      onTriggerAction() {},
    }))
    expect(html).toContain('class="lens-date-trigger"')
    expect(html).toContain('cursor:pointer')
    expect(html).toContain('2026/12/11')
    expect(html).toContain('预计上线日期（必填）')
    expect(html).not.toContain('type="date"')

    const mounted = mountSurface({
      state,
      renderExtension: () => null,
      onSubmit() {},
      fallback: null,
    })
    expect(mounted).not.toBeNull()
    mounted?.processor.dispose()
  })
})
