import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { AssistantBlock } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { AttachmentContext, workspaceAttachment } from '../src/client/attachments.js'
import { displayBlocks, galleryImages } from '../src/client/blocks.js'
import { LensSurface } from '../src/client/surface.js'
import { buildOfficialMessage, mountSurface } from '../src/client/official-adapter.js'
import { applyA2UIMessage, createEmptySurfaceState, SurfaceStore } from '../src/shared/reducer.js'
import { validateA2UIMessage, validateComponentNode } from '../src/shared/schema.js'
import { BASIC_CATALOG_ID } from '../src/shared/types.js'

function report() {
  const message = validateA2UIMessage({
    createSurface: {
      surfaceId: 'weather', catalogId: BASIC_CATALOG_ID,
      components: [
        { id: 'root', component: 'Card', children: ['tabs'] },
        { id: 'tabs', component: 'Tabs', props: { labels: ['截图与来源'] }, children: ['content'] },
        { id: 'content', component: 'Stack', children: ['photos', 'report'] },
        { id: 'photos', component: 'ImageGallery', props: { items: [
          { path: './天气/杭州.png', title: '杭州天气', description: '未来三天' },
          { path: 'rain.png', title: '降水量' },
        ] } },
        { id: 'report', component: 'File', props: { path: './report.md', title: '完整报告' } },
      ],
    },
  })
  const state = createEmptySurfaceState()
  applyA2UIMessage(state, message!)
  state.final = true
  return state
}

it('原生标签页显示缩略图、附件操作和无法匹配的文件名', () => {
  const raw = '截图 `./天气/杭州.png`，报告 `./report.md`'
  const resolve = (path: string) => workspaceAttachment(
    path, raw, undefined, value => 'https://host/files/' + encodeURIComponent(value), () => {},
  )
  const html = renderToStaticMarkup(createElement(AttachmentContext.Provider, { value: resolve },
    createElement(LensSurface, { store: new SurfaceStore(report()), onAction() {} }),
  ))
  expect(html.match(/<img /g)).toHaveLength(1)
  expect(html).toContain('杭州天气')
  expect(html).toContain('未来三天')
  expect(html).toContain('rain.png')
  expect(html).toContain('完整报告')
  expect(html).toContain('download="report.md"')
  expect(html).toContain('object-position:top')
})

it('共享快照保留文件信息，官方渲染器可以挂载两个扩展组件', () => {
  const state = report()
  state.snapshot = buildOfficialMessage(state)!.message
  const photos = state.snapshot.createSurface.components.find(node => node.id === 'photos')
  expect(photos?.component).toBe('Text')
  expect(photos?.text).toContain('杭州天气 · ./天气/杭州.png')
  const mounted = mountSurface({ state, renderExtension: () => null, fallback: null, onSubmit() {} })
  expect(mounted?.surface).toBeDefined()
  mounted?.processor.dispose()
})

it('只对本轮确认的文件或原文明确给出的工作区路径启用访问', () => {
  let opened = ''
  const resolved: string[] = []
  const resolve = (path: string) => workspaceAttachment(
    path, '文件 `./../secret.png`',
    { resolve: name => name === 'a.png'
      ? { title: '/work/a.png', label: '图片', open: () => { opened = name } }
      : undefined },
    value => { resolved.push(value); return 'dsh-app://app/api/file?path=' + value },
    () => {},
  )
  expect(resolve('unknown.png')).toEqual({})
  expect(resolve('./../secret.png')).toEqual({})
  expect(resolve('./extra.png')).toEqual({})
  resolve('a.png').open?.()
  expect(opened).toBe('a.png')
  expect(resolved).toEqual(['/work/a.png'])
})

it('仅去除已在最终画廊中唯一匹配的消息图片，保留原文和同名图片', () => {
  const state = report()
  const image = { kind: 'image', attachment: { name: 'rain.png', attachmentId: 'one' } } as AssistantBlock
  const other = { kind: 'image', attachment: { name: 'other.png', attachmentId: 'two' } } as AssistantBlock
  const blocks = [image, other]
  const images = galleryImages(blocks, state)
  expect(displayBlocks(blocks, true, images)).toEqual([other])
  expect(displayBlocks(blocks, false, images)).toEqual([other])
  expect(displayBlocks(blocks, false)).toEqual(blocks)
  expect(galleryImages([image, image], state).size).toBe(0)
  expect(galleryImages(blocks, { ...state, final: false }).size).toBe(0)
  state.components.delete('content')
  expect(galleryImages(blocks, state).size).toBe(0)
})

it('拒绝外部地址、空画廊和非图片条目', () => {
  for (const items of [[], [{ path: 'https://host/a.jpg' }], [{ path: 'a.md' }], [{ path: 1 }]]) {
    expect(validateComponentNode({ id: 'g', component: 'ImageGallery', props: { items } })).toBeNull()
  }
  expect(validateComponentNode({ id: 'f', component: 'File', props: { path: 'file:///a.md' } })).toBeNull()
})

it('解析普通列表中的工作区相对路径，兼容中文括号和带空格的文件名', () => {
  const path = 'hangzhou-weather/天气预报 (1).png'
  let opened = ''
  const resolve = (raw: string) => workspaceAttachment(
    path, raw, undefined, value => '/api/file?path=' + value, value => { opened = value },
  )
  const image = resolve('- ' + path + '（预报页视口截图）')
  expect(image.url).toBe('/api/file?path=' + path)
  image.open?.()
  expect(opened).toBe(path)
  expect(resolve('other/' + path)).toEqual({})
  expect(resolve(path + '.bak')).toEqual({})
  expect(resolve('https://host/' + path)).toEqual({})
})
