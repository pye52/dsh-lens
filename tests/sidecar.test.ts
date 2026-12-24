import { describe, expect, it } from 'vitest'
import { LensSidecar } from '../src/runtime/sidecar.js'
import { DEFAULT_LENS_CONFIG, MVP_CATALOG_ID } from '../src/shared/types.js'

describe('LensSidecar', () => {
  it('报名表单传递类型和字段要求，保留可编辑字段及提交绑定', async () => {
    const userQuery = '请生成一个带姓名、邮箱和提交按钮的可交互报名表单'
    const assistantText = '请填写姓名和邮箱，点击提交报名。'
    const name = { '@path': '/name' }
    const email = { '@path': '/email' }
    const action = { event: 'submit', context: { name, email } }
    const sidecar = new LensSidecar({
      async *streamText(params) {
        expect(JSON.parse(params.user)).toMatchObject({ userQuery, assistantText, hint: 'form' })
        yield '{"type":"meta","shouldRender":true}\n'
        yield JSON.stringify({
          createSurface: {
            surfaceId: 'signup',
            catalogId: MVP_CATALOG_ID,
            dataModel: { name: '', email: '' },
            components: [
              { id: 'root', component: 'Card', children: ['name', 'email', 'submit'] },
              { id: 'name', component: 'TextField', props: { label: '姓名', value: name } },
              { id: 'email', component: 'TextField', props: { label: '邮箱', value: email } },
              { id: 'submit', component: 'Button', props: { label: '提交报名' }, action },
            ],
          },
        })
      },
    }, DEFAULT_LENS_CONFIG)

    const output = await Array.fromAsync(sidecar.transform({
      userQuery, assistantText, hint: 'form', signal: new AbortController().signal,
    }))
    expect(output[1]).toMatchObject({
      kind: 'a2ui',
      message: {
        createSurface: {
          components: [
            { component: 'Card' },
            { component: 'TextField', props: { value: name } },
            { component: 'TextField', props: { value: email } },
            { component: 'Button', action },
          ],
        },
      },
    })
  })

  it('专属指示可读取上次修改后的组件，后续自动渲染仍只使用摘要', async () => {
    const requests = []
    const sidecar = new LensSidecar({
      async *streamText(params) {
        requests.push(JSON.parse(params.user))
        yield '{"type":"meta","shouldRender":true}\n'
        yield JSON.stringify({ updateComponents: {
          surfaceId: 's', components: [{ id: 'root', component: 'Card', props: { title: '新标题' } }],
        } })
      },
    }, DEFAULT_LENS_CONFIG)
    sidecar.hydrateFromLog([{
      turn: 1, step: 1, final: true, surfaceId: 's',
      messages: [{ createSurface: {
        surfaceId: 's', catalogId: MVP_CATALOG_ID,
        components: [{ id: 'root', component: 'Card', props: { title: '原标题' } }],
      } }],
    }])
    const input = { userQuery: '', assistantText: '', hint: 'auto', signal: new AbortController().signal } as const
    for (const lensInstructions of ['修改标题', '调整样式']) {
      await Array.fromAsync(sidecar.transform({ ...input, lensInstructions, updateOnly: true }))
    }
    await Array.fromAsync(sidecar.transform({ ...input, userQuery: '继续', assistantText: '更新卡片' }))
    expect(requests[0].activeSurfaces[0].components[0].props.title).toBe('原标题')
    expect(requests[1].activeSurfaces[0].components[0].props.title).toBe('新标题')
    expect(requests[2]).not.toHaveProperty('lensInstructions')
    expect(requests[2].activeSurfaces[0]).not.toHaveProperty('components')
  })

  it('streams meta + A2UI messages, strips code fences, and hydrates from logs', async () => {
    let seenPayload = ''
    const sidecar = new LensSidecar(
      {
        async *streamText(params) {
          seenPayload = params.user
          yield '```jsonl\n'
          yield '{"type":"meta","shouldRender":true,"mode":"collapse","leadText":"对比结果如下"}\n'
          yield `{"createSurface":{"surfaceId":"cmp-1","catalogId":"${MVP_CATALOG_ID}","root":"root","components":[{"id":"root","component":"Card","children":["t1"]},{"id":"t1","component":"Text","props":{"text":{"@path":"/title"}}}]}}\n`
          yield '{"updateDataModel":{"surfaceId":"cmp-1","path":"/title","value":"方案对比"}}\n'
          yield '```'
        },
      },
      DEFAULT_LENS_CONFIG,
    )

    const out = []
    for await (const chunk of sidecar.transform({
      userQuery: '对比方案',
      assistantText: '详细方案文本...',
      hint: 'table',
      provider: 'deepseek',
      model: 'deepseek-chat',
      signal: new AbortController().signal,
    })) {
      out.push(chunk)
    }

    expect(out).toHaveLength(3)
    expect(out[0]).toMatchObject({
      kind: 'meta',
      meta: { shouldRender: true, mode: 'collapse', leadText: '对比结果如下' },
    })
    expect(sidecar.activeSurfaceCount).toBe(1)

    // Hydrate a brand new sidecar instance from persisted events and verify activeSurfaces is carried
    const restored = new LensSidecar(
      {
        async *streamText(params) {
          seenPayload = params.user
          yield '{"type":"meta","shouldRender":false}'
        },
      },
      DEFAULT_LENS_CONFIG,
    )
    restored.hydrateFromLog([
      {
        turn: 1,
        step: 1,
        surfaceId: 'cmp-1',
        messages: out.slice(1).map((c) => {
          if (c.kind !== 'a2ui') throw new Error('expected a2ui')
          return c.message
        }),
        final: true,
      },
      {
        turn: 2,
        step: 1,
        surfaceId: 'cmp-1',
        messages: [{ updateDataModel: { surfaceId: 'cmp-1', path: '/title', value: '未完成的补丁' } }],
        final: false,
      },
    ])
    expect(restored.activeSurfaceCount).toBe(1)

    const secondOut = []
    for await (const chunk of restored.transform({
      userQuery: '再改一下',
      assistantText: '新回复',
      hint: 'table',
      signal: new AbortController().signal,
    })) {
      secondOut.push(chunk)
    }
    expect(secondOut).toEqual([{ kind: 'meta', meta: { type: 'meta', shouldRender: false, mode: 'collapse', leadText: '' } }])
    const parsedReq = JSON.parse(seenPayload)
    expect(parsedReq.activeSurfaces).toEqual([
      {
        surfaceId: 'cmp-1',
        componentIds: ['root', 't1'],
        dataModel: { title: '方案对比' },
      },
    ])
  })

  it('performs one diagnostic self-repair retry on missing_surface_root', async () => {
    const seen: Record<string, unknown>[] = []
    const sidecar = new LensSidecar(
      {
        async *streamText(params) {
          seen.push(JSON.parse(params.user) as Record<string, unknown>)
          if (seen.length === 1) {
            yield '{"type":"meta","shouldRender":true}\n'
            yield JSON.stringify({
              createSurface: {
                surfaceId: 'r1',
                catalogId: MVP_CATALOG_ID,
                components: [{ id: 'orphan', component: 'Text', text: 'oops' }],
              },
            })
            return
          }
          yield '{"type":"meta","shouldRender":true}\n'
          yield JSON.stringify({
            createSurface: {
              surfaceId: 'r1',
              catalogId: MVP_CATALOG_ID,
              components: [{ id: 'root', component: 'Text', text: 'fixed' }],
            },
          })
        },
      },
      { ...DEFAULT_LENS_CONFIG, sidecarRepair: true },
    )

    const out = await Array.fromAsync(
      sidecar.transform({
        userQuery: 'Show status',
        assistantText: 'All good',
        hint: 'auto',
        signal: new AbortController().signal,
      }),
    )
    expect(seen).toHaveLength(2)
    expect(seen[1]).toHaveProperty('repairError')
    expect((seen[1].repairError as { code: string }).code).toBe('missing_surface_root')
    expect(sidecar.activeSurfaceCount).toBe(1)
    expect(out.at(-1)).toMatchObject({ kind: 'a2ui', surfaceId: 'r1' })
  })

  it('does not retry when the sidecar declines to render', async () => {
    let calls = 0
    const sidecar = new LensSidecar(
      {
        async *streamText() {
          calls++
          yield '{"type":"meta","shouldRender":false}'
        },
      },
      { ...DEFAULT_LENS_CONFIG, sidecarRepair: true },
    )
    const out = await Array.fromAsync(
      sidecar.transform({
        userQuery: 'hi',
        assistantText: 'hello',
        hint: 'auto',
        signal: new AbortController().signal,
      }),
    )
    expect(calls).toBe(1)
    expect(out[0]).toMatchObject({ kind: 'meta', meta: { shouldRender: false } })
  })

  it('rewrites repaired surfaceId to match the first emitted surfaceId', async () => {
    const seen: Record<string, unknown>[] = []
    const sidecar = new LensSidecar(
      {
        async *streamText(params) {
          seen.push(JSON.parse(params.user) as Record<string, unknown>)
          if (seen.length === 1) {
            yield '{"type":"meta","shouldRender":true}\n'
            yield JSON.stringify({
              createSurface: {
                surfaceId: 's1',
                catalogId: MVP_CATALOG_ID,
                components: [{ id: 'orphan', component: 'Text', text: 'oops' }],
              },
            })
            return
          }
          yield '{"type":"meta","shouldRender":true}\n'
          yield JSON.stringify({
            createSurface: {
              surfaceId: 's2',
              catalogId: MVP_CATALOG_ID,
              components: [{ id: 'root', component: 'Text', text: 'repaired' }],
            },
          })
        },
      },
      { ...DEFAULT_LENS_CONFIG, sidecarRepair: true },
    )

    const out = await Array.fromAsync(
      sidecar.transform({
        userQuery: 'Show status',
        assistantText: 'All good',
        hint: 'auto',
        signal: new AbortController().signal,
      }),
    )
    expect(seen).toHaveLength(2)
    expect((seen[1].repairError as { requiredSurfaceId?: string }).requiredSurfaceId).toBe('s1')
    const repairedChunk = out.at(-1)
    expect(repairedChunk).toMatchObject({ kind: 'a2ui', surfaceId: 's1' })
    expect(sidecar.activeSurfaceCount).toBe(1)
  })

  it('triggers one repair retry when component IDs violate UAX 31 rules', async () => {
    const seen: Record<string, unknown>[] = []
    const sidecar = new LensSidecar(
      {
        async *streamText(params) {
          seen.push(JSON.parse(params.user) as Record<string, unknown>)
          if (seen.length === 1) {
            yield '{"type":"meta","shouldRender":true}\n'
            yield JSON.stringify({
              createSurface: {
                surfaceId: 'id_check',
                catalogId: MVP_CATALOG_ID,
                components: [
                  { id: 'root', component: 'Column', children: ['stat-req'] },
                  { id: 'stat-req', component: 'Text', text: 'bad id' },
                ],
              },
            })
            return
          }
          yield '{"type":"meta","shouldRender":true}\n'
          yield JSON.stringify({
            createSurface: {
              surfaceId: 'id_check',
              catalogId: MVP_CATALOG_ID,
              components: [
                { id: 'root', component: 'Column', children: ['stat_req'] },
                { id: 'stat_req', component: 'Text', text: 'good id' },
              ],
            },
          })
        },
      },
      { ...DEFAULT_LENS_CONFIG, sidecarRepair: true },
    )

    const out = await Array.fromAsync(
      sidecar.transform({
        userQuery: 'Show metrics',
        assistantText: 'Metrics ready',
        hint: 'table',
        signal: new AbortController().signal,
      }),
    )
    expect(seen).toHaveLength(2)
    expect((seen[1].repairError as { detail: string }).detail).toContain('stat-req')
    expect(out.at(-1)).toMatchObject({ kind: 'a2ui', surfaceId: 'id_check' })
  })

  it('streams intra-line components incrementally and reconciles dataModel on line end', async () => {
    const fullLine = JSON.stringify({
      createSurface: {
        surfaceId: 'tok_stream',
        catalogId: MVP_CATALOG_ID,
        components: [
          { id: 'root', component: 'Column', children: ['head', 'body'] },
          { id: 'head', component: 'Text', text: { '@path': '/title' } },
          { id: 'body', component: 'Text', text: 'Details' },
        ],
        dataModel: { title: 'Live Title' },
      },
    })

    const sidecar = new LensSidecar(
      {
        async *streamText() {
          yield '{"type":"meta","shouldRender":true,"mode":"collapse","leadText":"Streaming"}\n'
          for (let i = 0; i < fullLine.length; i += 24) {
            yield fullLine.slice(i, i + 24)
          }
        },
      },
      { ...DEFAULT_LENS_CONFIG, sidecarRepair: false },
    )

    const out = await Array.fromAsync(
      sidecar.transform({
        userQuery: 'Show report',
        assistantText: 'Report body',
        hint: 'auto',
        signal: new AbortController().signal,
      }),
    )

    expect(out[0]).toMatchObject({ kind: 'meta' })
    const a2ui = out.slice(1).map(c => (c.kind === 'a2ui' ? c.message : null))
    expect(a2ui.length).toBeGreaterThanOrEqual(4)
    expect(a2ui[0]).toMatchObject({ createSurface: { surfaceId: 'tok_stream', components: [{ id: 'root' }] } })
    expect(a2ui.some(m => m && 'updateComponents' in m && m.updateComponents.components.some(c => c.id === 'head'))).toBe(true)
    expect(a2ui.some(m => m && 'updateComponents' in m && m.updateComponents.components.some(c => c.id === 'body'))).toBe(true)
    expect(a2ui.at(-1)).toMatchObject({ updateDataModel: { surfaceId: 'tok_stream', path: '/', value: { title: 'Live Title' } } })

    const snap = sidecar.snapshot('tok_stream')
    expect(snap.snapshot?.createSurface.components).toHaveLength(3)
    expect(snap.snapshot?.createSurface.dataModel).toEqual({ title: 'Live Title' })
  })
})
