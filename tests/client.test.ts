import { describe, expect, it } from 'vitest'
import type { AssistantBlock } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { displayBlocks } from '../src/client/mount.js'
import { buildOfficialMessage, mountSurface } from '../src/client/official-adapter.js'
import { applyA2UIMessage, createEmptySurfaceState } from '../src/shared/reducer.js'
import { BASIC_CATALOG_ID, DATA_CATALOG_ID } from '../src/shared/types.js'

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
