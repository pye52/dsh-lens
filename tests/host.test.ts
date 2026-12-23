import { Context } from '@deepseek-ai/cordis'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@deepseek-ai/dsh-agent-loop-testkit'
import { ConversationNodeAssembler } from '@deepseek-ai/dsh-client-ui-conversation/src/client/conversation/assembler.ts'
import { createUserMessage, LlmAdapter, type GenerateOptions, type StreamChunk } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { pluginRecordOf } from '@deepseek-ai/dsh-session-store'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { lensSurfaceDefinition, lensTurnDefinition } from '../src/client/records.js'
import * as lens from '../src/runtime/index.js'
import { requestsLiteralOutput } from '../src/runtime/structured.js'
import { DEBUG, startDiagnostics } from '../src/runtime/logger.js'
import { MAIN_AGENT_LENS_PROMPT } from '../src/runtime/prompts.js'
import { LENS_EVENT_TYPES, MVP_CATALOG_ID } from '../src/shared/types.js'

class ScriptedAdapter extends LlmAdapter {
  readonly requests: GenerateOptions[] = []

  constructor(private readonly responses: readonly string[]) {
    super()
  }

  override async resolveModel(provider: string, model: string) {
    return { provider, id: model, name: model }
  }

  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const text = this.responses[this.requests.length]
    this.requests.push(options)
    if (text === undefined) throw new Error('模型响应脚本已用完')

    if (text === 'retry') {
      yield { type: 'finish', reason: { kind: 'error', failure: { code: 'UNKNOWN', message: '重试' } } }
      return
    }
    if (text === 'tool') {
      const block = { type: 'tool-call', id: 'call-1', name: 'orders', arguments: '{}' } as const
      yield { type: 'block-start', index: 0, blockType: 'tool-call' }
      yield { type: 'tool-call-delta', index: 0, id: block.id, name: block.name, argumentsDelta: '{}' }
      yield { type: 'block-end', index: 0, block }
      yield { type: 'finish', reason: { kind: 'tool-calls' } }
      return
    }

    yield { type: 'block-start', index: 0, blockType: 'text' }
    if (text === 'hang') {
      await new Promise<void>((_, reject) => {
        const signal = options.signal
        signal?.throwIfAborted()
        signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
      return
    }

    for (const char of text) yield { type: 'text-delta', index: 0, text: char }
    yield { type: 'block-end', index: 0, block: { type: 'text', text } }
    yield { type: 'usage', usage: { inputTokens: 10, outputTokens: text.length } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}

function collectDiagnostics(ctx: Context) {
  const entries: string[] = []
  ctx.logger.exporter({
    levels: { default: 3 },
    export({ args: [message] }) {
      if (typeof message === 'string' && message.startsWith('dsh-lens ')) entries.push(message)
    },
  })
  return entries
}

async function createSession(responses: string[], fallbackTimeoutMs = 120_000) {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  await mountAgentLoopTestDependencies(ctx)
  const fiber = await ctx.plugin(lens, { passthroughMaxChars: 0, fallbackTimeoutMs })
  const harness = await mountAgentLoopTestHarness(ctx)
  const adapter = new ScriptedAdapter(responses)
  ctx.llm.registerAdapter(['mock'], adapter)
  const agent = await harness.create('lens-test', { provider: 'mock', model: 'test' })
  const records = () => agent.session.snapshotEvents().map(pluginRecordOf).filter(Boolean)
  async function send(text: string) {
    agent.followup(createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } }))
    await agent.whenIdle()
  }
  const generation = (generationEnabled: boolean) =>
    fiber.update({ passthroughMaxChars: 0, fallbackTimeoutMs, generationEnabled })
  return { send, agent, adapter, records, ctx, generation }
}

const meta = { type: 'meta', shouldRender: true, mode: 'collapse' }
const create = { createSurface: { surfaceId: 's', catalogId: MVP_CATALOG_ID } }
const components = {
  updateComponents: {
    surfaceId: 's',
    components: [{ id: 'root', component: 'Button', action: { event: 'submit' } }],
  },
}
const patch = { updateDataModel: { surfaceId: 's', path: '/count', value: 2 } }
const lines = (...entries: unknown[]) => entries.map(entry => JSON.stringify(entry)).join('\n')

function replayChat(events: readonly SessionEvent[]) {
  const assembler = new ConversationNodeAssembler(
    { entries: () => [lensTurnDefinition, lensSurfaceDefinition], fallbackEntry: () => undefined },
    { entries: () => [{
      target: 'chat',
      create: () => ({ empty: null, replace: input => input, apply: input => input }),
    }] },
  )
  assembler.activateTarget('chat')
  assembler.replaceWindow(events.map(event => ({ event, kind: 'durable' })), false)
  assembler.flush()
  return assembler.snapshot('chat')
}

function replay(events: readonly SessionEvent[]) {
  return replayChat(events).timeline.turns
}

describe('Sidecar diagnostics', () => {
  it('summarizes partial output at abort without logging content', async () => {
    const ctx = new Context()
    onTestFinished(async () => { await ctx.fiber.dispose() })
    const entries = collectDiagnostics(ctx)
    const controller = new AbortController()
    const trace = startDiagnostics(ctx.logger, controller.signal, 'mock', 'test', 1, 0)!
    trace.record({ type: 'reasoning-delta', index: 0, text: 'private' })
    trace.record({ type: 'reasoning-delta', index: 0, text: 'notes' })
    trace.record({ type: 'text-delta', index: 1, text: 'partial' })
    trace.parsed('meta')
    expect(entries).toEqual([])
    controller.abort('sidecar_timeout_120000ms')
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatch(/reasoning=\d+ text=\d+ meta=\d+ surface=-/)
    expect(entries[0]).toContain('reasoningChars=12 textChars=7')
    expect(entries[0]).not.toMatch(/private|notes|partial/)
  })

  it('keeps provider error codes and omits free-form errors', async () => {
    const ctx = new Context()
    onTestFinished(async () => { await ctx.fiber.dispose() })
    const entries = collectDiagnostics(ctx)
    const controller = new AbortController()
    const trace = startDiagnostics(ctx.logger, controller.signal, 'mock', 'test', 1, 0)!
    const failure = { code: 'RATE_LIMIT', status: 429, message: 'private response' }
    trace.record({ type: 'finish', reason: { kind: 'error', failure } })
    trace.failed(new Error(failure.message))
    controller.abort(failure.message)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toContain('result=error finish=error code=RATE_LIMIT status=429')
    expect(entries[0]).not.toContain('private')
  })
})

it('distinguishes truncated output from malformed JSON', () => {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  const controller = new AbortController()
  const trace = startDiagnostics(ctx.logger, controller.signal, 'mock', 'test', 1, 0)
  trace.jsonLine(false)
  trace.record({ type: 'finish', reason: { kind: 'max-tokens' } })
  expect(trace.emptyReason()).toBe('sidecar_output_truncated')
  controller.abort('disposed')
})

describe('新版宿主集成', () => {
  it('在其他步骤插件和主模型看到输入前剥离指示，无标记的回复也生成界面', async () => {
    const { ctx, send, agent, adapter, records } = await createSession([
      '订单共 2 笔', lines(meta, create, components), '后续回复',
    ])
    const entries = collectDiagnostics(ctx)
    const seen: string[] = []
    ctx.on('agent/pre-step', ({ messages }, next) => {
      seen.push(JSON.stringify(messages))
      return next()
    })
    await send('查询订单\n<lens>只画红色图表</lens>')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    if (DEBUG) {
      expect(entries).toHaveLength(1)
      expect(entries[0]).toMatch(/mock\/test .*result=settled finish=stop .*meta=\d+ surface=\d+/)
      expect(entries[0]).not.toMatch(/查询订单|红色图表|createSurface|submit/)
    } else {
      expect(entries).toEqual([])
    }
    const payload = JSON.parse(adapter.requests[1].messages[0].content[0].text)
    expect(payload).toMatchObject({
      userQuery: '查询订单', assistantText: '订单共 2 笔', lensInstructions: '只画红色图表', hint: 'auto',
    })
    await send('继续')
    expect(adapter.requests).toHaveLength(3)
    const visible = [seen, adapter.requests[0].messages, adapter.requests[2].messages, agent.session.deriveMessages(), records()]
    expect(JSON.stringify(visible)).not.toMatch(/<\/?lens>|只画红色图表/)
    expect(JSON.stringify(adapter.requests[0].messages)).toContain('查询订单')
  })

  it('keeps reply-only form context out of the sidecar request', async () => {
    const { send, adapter, records } = await createSession([
      '<!--ui:form-->Choose a goal', lines(meta, create, components),
    ])
    await send('Full configuration and execution rules\n<lens>@reply-only\nShow a short form</lens>')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    expect(JSON.stringify(adapter.requests[0].messages)).toContain('Full configuration')
    const payload = JSON.parse(adapter.requests[1].messages[0].content[0].text)
    expect(payload).toMatchObject({
      userQuery: '', assistantText: 'Choose a goal', lensInstructions: 'Show a short form', hint: 'form',
    })
    expect(JSON.stringify(payload)).not.toContain('Full configuration')
  })

  it('纯指示只调用界面模型，补丁更新原卡片，不写入主模型历史', async () => {
    const { ctx, send, agent, adapter, records } = await createSession([
      '<!--ui:form-->确认', lines(meta, create, components), lines(meta, patch), '继续处理',
    ])
    await send('创建表单')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    const before = agent.session.deriveMessages()
    ctx.systemPrompt.context({ name: 'directory', order: 0, text: '新增上下文' })
    await send('<lens>数量改成二</lens>')
    expect(adapter.requests).toHaveLength(3)
    const payload = JSON.parse(adapter.requests[2].messages[0].content[0].text)
    expect(payload).toMatchObject({
      userQuery: '', assistantText: '', updateOnly: true, lensInstructions: '数量改成二',
      activeSurfaces: [{ surfaceId: 's', components: [{ id: 'root', component: 'Button' }] }],
    })
    expect(agent.session.deriveMessages()).toEqual(before)
    expect(records().at(-1)?.data).toMatchObject({ turn: 2, phase: 'settled' })
    expect(records().filter(e => e.type === LENS_EVENT_TYPES.displayOverride)).toHaveLength(1)
    expect(replay(await agent.session.readEvents()).get(1).steps[0].data.get('lens-surface').dataModel).toEqual({ count: 2 })
    await send('继续')
    expect(adapter.requests).toHaveLength(4)
    expect(JSON.stringify(adapter.requests[3].messages)).not.toContain('数量改成二')
  })

  it('格式错误、没有可更新卡片和空指示均不调用模型', async () => {
    const { send, agent, adapter, records } = await createSession(['正常回复'])
    await send('测试<lens>未闭合')
    expect(records().at(-1)?.data.reason).toBe('invalid_instructions')
    await send('<lens>更新图表</lens>')
    expect(records().at(-1)?.data.reason).toBe('no_surface')
    expect(replayChat(await agent.session.readEvents()).nodes).toMatchObject([
      { kind: 'lens-turn', visibility: 'visible', data: { reason: 'invalid_instructions' } },
      { kind: 'lens-turn', visibility: 'visible', data: { reason: 'no_surface' } },
    ])
    await send('<lens>  </lens>')
    expect(adapter.requests).toHaveLength(0)
    await send('普通问题<lens></lens>')
    expect(adapter.requests).toHaveLength(1)
    expect(JSON.stringify(adapter.requests[0].messages)).not.toContain('<lens>')
  })

  it('纯指示拒绝创建、删除和未知卡片，失败时原卡片保持不变', async () => {
    const { send, agent, records, adapter } = await createSession([
      '<!--ui:form-->确认', lines(meta, create, components),
      lines(meta, patch, create), lines(meta, { deleteSurface: { surfaceId: 's' } }),
      lines(meta, { updateDataModel: { surfaceId: 'missing', path: '/x', value: 1 } }),
    ])
    await send('创建表单')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    for (let i = 0; i < 3; i++) {
      await send('<lens>更新表单</lens>')
      expect(records().at(-1)?.data).toMatchObject({ turn: i + 2, phase: 'fallback' })
    }
    expect(adapter.requests).toHaveLength(5)
    expect(records().filter(e => e.type === LENS_EVENT_TYPES.surface && e.data.turn > 1)).toEqual([])
    expect(replay(await agent.session.readEvents()).get(1).steps[0].data.get('lens-surface').dataModel).toEqual({})
  })

  it('工具调用及请求重试沿用同一轮指示，只转换最终回复', async () => {
    const { send, ctx, records, adapter } = await createSession([
      'tool', 'retry', '<!--ui:table-->总计两笔', lines(meta, create, components),
    ])
    ctx.tools.register({
      name: 'orders', description: '查询订单', parameters: { type: 'object', properties: {} },
      output: {
        schema: { type: 'number' },
        render: (_, count) => [{ type: 'text', text: String(count) }],
      },
      async execute() { return 2 },
    })
    ctx.once('agent/request-error', async () => ({ kind: 'retry' }))
    await send('统计订单<lens>使用卡片</lens>')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    expect(adapter.requests).toHaveLength(4)
    expect(adapter.requests[1].messages.some(message => message.role === 'tool')).toBe(true)
    expect(JSON.stringify(adapter.requests.slice(0, 3).map(r => r.messages))).not.toMatch(/<\/?lens>|使用卡片/)
    expect(JSON.parse(adapter.requests[3].messages[0].content[0].text)).toMatchObject({
      hint: 'table', lensInstructions: '使用卡片', assistantText: '总计两笔',
    })
    expect(records().filter(e => e.data.phase === 'streaming')).toHaveLength(1)
  })

  it('从事件恢复会话后仍能独立修改界面，旧指示不进入新请求', async () => {
    const { send, ctx, agent, records, adapter } = await createSession([
      '确认', lines(meta, create, components), lines(meta, patch), '继续处理',
    ])
    await send('创建表单<lens>自定义布局</lens>')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    const data = await ctx.sessionData.create({ ...agent.session.header, id: 'restored' }, {
      seed: await agent.session.readEvents(),
    })
    const { agent: restored } = await ctx.agents.createFromData(data, {
      mode: 'restore', agentOptions: agent.options,
    })
    for (const text of ['<lens>数量改为二</lens>', '继续']) {
      restored.followup(createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text }] }))
      await restored.whenIdle()
    }
    expect(adapter.requests).toHaveLength(4)
    const update = JSON.parse(adapter.requests[2].messages[0].content[0].text)
    expect(update.activeSurfaces[0].components[0].component).toBe('Button')
    expect(update.lensInstructions).toBe('数量改为二')
    expect(JSON.stringify(adapter.requests[3].messages)).not.toMatch(/<\/?lens>|数量改为二|自定义布局/)
    const turns = replay(await restored.session.readEvents())
    expect(turns.get(1).steps[0].data.get('lens-surface').dataModel).toEqual({ count: 2 })
  })

  it('进行中的指示不影响其他会话，取消后不影响下一轮', async () => {
    const { send, ctx, agent, records, adapter } = await createSession(['hang', '独立回复', '正常回复'])
    const { agent: other } = await ctx.agents.create({ sessionId: 'other', agentOptions: agent.options })
    const running = send('查询<lens>按天分组</lens>')
    await vi.waitFor(() => expect(adapter.requests).toHaveLength(1))
    other.followup(createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: '其他问题' }] }))
    await other.whenIdle()
    agent.cancel({ kind: 'user' })
    await running
    await send('继续')
    expect(adapter.requests).toHaveLength(3)
    expect(records()).toEqual([])
    expect(JSON.stringify(adapter.requests.map(r => r.messages))).not.toContain('按天分组')
  })

  it('显式请求被界面模型拒绝时保留原文', async () => {
    const { send, agent, records } = await createSession([
      '没有查询到订单', lines({ type: 'meta', shouldRender: false }),
    ])
    await send('查询订单<lens>折线图</lens>')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('fallback'))
    expect(agent.session.deriveMessages().at(-1).content[0].text).toBe('没有查询到订单')
    expect(records().some(e => e.type === LENS_EVENT_TYPES.displayOverride)).toBe(false)
  })

  it('首次请求包含交付规则，用户确认后才生成消息内表单', async () => {
    const { send, adapter, records } = await createSession([
      '你希望在对话中填写，还是生成独立网页？',
      '<!--ui:form-->\n填写姓名后提交',
      lines(meta, create, components),
    ])
    await send('做一个报名系统')
    const system = adapter.requests[0].messages.find(message => message.role === 'system')
    expect(system?.content).toEqual(expect.arrayContaining([
      expect.objectContaining({ text: expect.stringContaining(MAIN_AGENT_LENS_PROMPT) }),
    ]))
    expect(adapter.requests).toHaveLength(1)
    expect(records()).toEqual([])

    await send('在这里填写')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    const payload = JSON.parse(adapter.requests[2].messages[0].content[0].text)
    expect(payload).toMatchObject({ userQuery: '在这里填写', hint: 'form' })
    expect(payload.assistantText.trimStart()).toBe('填写姓名后提交')
  })

  it('文件交付说明中的验收清单标记不会触发界面模型', async () => {
    const { send, adapter, records } = await createSession([
      '已生成报名网页。\n\n<!--ui:checklist-->\n- [x] 姓名和邮箱',
    ])
    await send('生成可独立打开的报名网页')
    expect(adapter.requests).toHaveLength(1)
    expect(records()).toEqual([])
  })

  it('普通对话不生成插件记录', async () => {
    const { send, adapter, records } = await createSession(['你好'])
    await send('打招呼')
    expect(adapter.requests).toHaveLength(1)
    expect(records()).toEqual([])
  })

  it('宿主在用户操作后补充上下文时，界面模型仍收到用户本人的输入', async () => {
    const { send, agent, ctx, adapter, records } = await createSession([
      '<!--ui:form-->请确认', lines(meta, create, components),
    ])
    ctx.systemPrompt.context({ name: 'directory', order: 0, text: '宿主附加上下文' })
    const action = '[A2UI Action] 提交订单'
    await send(action)
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    const inputs = agent.session.deriveMessages().filter(message => message.role === 'user')
    expect(inputs.at(-1)?.source.kind).toBe('runtime-context')
    expect(JSON.parse(adapter.requests[1].messages[0].content[0].text).userQuery).toBe(action)
  })

  it('子模型超时会中止请求，保留主回复，下一轮正常运行', async () => {
    const first = '<!--ui:form-->请确认'
    const { send, adapter, agent, records, ctx } = await createSession([first, 'hang', '正常'], 1000)
    const entries = collectDiagnostics(ctx)
    await send('确认')
    await vi.waitFor(() => {
      expect(records().at(-1)?.data).toMatchObject({ phase: 'fallback', reason: 'sidecar_timeout_1000ms' })
    }, { timeout: 3000 })
    expect(entries).toHaveLength(1)
    expect(entries[0]).toContain('result=sidecar_timeout_1000ms')
    expect(entries[0]).toMatch(/first=\d+ reasoning=- text=- meta=- surface=-/)
    expect(entries[0]).toContain('reasoningChars=0 textChars=0')
    const events = await agent.session.readEvents()
    const turnEnd = events.findIndex(event => event.type === 'turn/end')
    const before = replay(events.slice(0, turnEnd + 1)).get(1)
    expect(before.data.get('lens-turn')[1].phase).toBe('streaming')
    const after = replay(events).get(1)
    expect(after.data.get('lens-turn')[1]).toMatchObject({
      phase: 'fallback', reason: 'sidecar_timeout_1000ms',
      targetMessageSeq: events.find(event => event.type === 'assistant/message')?.seq,
    })
    expect(after.steps[0].data.get('lens-surface')).toBeUndefined()
    expect(adapter.requests[1].signal?.aborted).toBe(true)
    expect(agent.session.deriveMessages().at(-1).content[0].text).toBe(first)
    await send('继续')
    expect(agent.session.deriveMessages().at(-1).content[0].text).toBe('正常')
  })

  it('原文保留，分批创建和跨轮补丁都能进入真实日志，并在原卡片回放', async () => {
    const first = '<!--ui:form-->请确认'
    const { send, agent, records, adapter } = await createSession([
      first, lines(meta, create, components), '<!--ui:form-->更新数量', lines(meta, patch),
    ])
    await send('创建表单')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    expect(agent.session.deriveMessages().at(-1).content[0].text).toBe(first)
    const original = await agent.session.readEvents()
    const turns = replay(original)
    const card = turns.get(1).steps[0].data.get('lens-surface')
    expect(card.components.get('root').action).toStrictEqual({ event: 'submit' })
    expect(card.final).toBe(true)
    expect(card.snapshot).toMatchObject({
      version: '1.0',
      createSurface: {
        surfaceId: 's',
        components: [
          { id: 'root_label', component: 'Text' },
          { id: 'root', component: 'Button', child: 'root_label', action: { event: { name: 'submit' } } },
        ],
      },
    })
    await send('[A2UI Action] 修改数量')
    await vi.waitFor(() => expect(records().at(-1)?.data).toMatchObject({ phase: 'settled', turn: 2 }))
    const restored = replay(await agent.session.readEvents())
    const updated = restored.get(1).steps[0].data.get('lens-surface')
    expect(updated.dataModel).toEqual({ count: 2 })
    expect(updated.snapshot.createSurface.dataModel).toEqual({ count: 2 })
    expect(updated.snapshot.createSurface.components).toEqual(card.snapshot.createSurface.components)
    expect(updated.rootId).toBe('root')
    expect(restored.get(2).steps[0].data.get('lens-surface')).toBeUndefined()
    expect(adapter.requests.at(-1).messages[0].content[0].text).toContain('"componentIds":["root"]')
    expect(records().filter(e => e.type === LENS_EVENT_TYPES.displayOverride)).toHaveLength(2)
  })

  it('无效的校验规则中止分批生成并恢复原文', async () => {
    const button = { id: 'root', component: 'Button', action: { event: 'save' }, '@checks': 'invalid' }
    const invalid = { updateComponents: { surfaceId: 's', components: [button] } }
    const { send, records } = await createSession(['<!--ui:form-->确认', lines(meta, create, invalid)])
    await send('表单')
    await vi.waitFor(() => expect(records().at(-1)?.data).toMatchObject({
      phase: 'fallback', reason: 'invalid_surface_components',
    }))
    expect(records().some(record => record.data.final)).toBe(false)
  })

  it('子模型拒绝或未生成根节点时只回退原文', async () => {
    const reply = '<!--ui:table-->正文'
    const { send, records } = await createSession([
      reply, lines({ type: 'meta', shouldRender: false }), reply, lines(meta, create),
    ])
    await send('首次')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('fallback'))
    await send('再次')
    await vi.waitFor(() => expect(records().at(-1)?.data).toMatchObject({ phase: 'fallback', turn: 2 }))
    expect(records().some(record => record.data.phase === 'settled')).toBe(false)
  })
})

describe('无界面标记的结构化回复', () => {
  const table = '已完成查询。\n\n| 日期 | 天气 |\n| :--- | ---: |\n| 周六 | 雨 |'

  it('最终提交后只转换一次，保留原始表格和用户问题', async () => {
    const { send, adapter, records } = await createSession([table, lines(meta, create, components)])
    await send('查询杭州天气，整理成表格')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    expect(adapter.requests).toHaveLength(2)
    expect(JSON.parse(adapter.requests[1].messages[0].content[0].text)).toMatchObject({
      userQuery: '查询杭州天气，整理成表格', assistantText: table, hint: 'table',
    })
  })

  it('多章节结合本轮真实图片交付触发，下一轮不复用图片信号', async () => {
    const reply = '## 出行建议\n优先地铁\n## 穿衣建议\n携带雨衣'
    const { send, agent, ctx, records, adapter } = await createSession([
      'tool', reply, lines(meta, create, components), reply,
    ])
    ctx.tools.register({
      name: 'orders', description: '保存天气截图', parameters: { type: 'object', properties: {} },
      output: { schema: { type: 'number' }, render: () => [{ type: 'text', text: '已保存' }] },
      async execute() {
        agent.session.append('deliverables/presented', {
          turn: 1, callId: 'call-1', files: [{ path: '/work/weather.png' }],
        })
        return 1
      },
    })
    await send('查询天气并保存截图')
    await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
    expect(JSON.parse(adapter.requests[2].messages[0].content[0].text).hint).toBe('auto')
    await send('重新描述建议')
    expect(adapter.requests).toHaveLength(4)
    expect(records().every(record => record.data.turn === 1)).toBe(true)
  })

  it.each([
    ['', 'sidecar_no_text'],
    ['private malformed output', 'sidecar_invalid_json'],
    [lines(create), 'sidecar_missing_meta'],
    [lines(meta), 'sidecar_missing_surface'],
    [lines(meta) + '\n{', 'sidecar_invalid_json'],
  ])('classifies unusable output without logging its contents (%s)', async (output, reason) => {
    const { ctx, records, send } = await createSession([table, output])
    const entries = collectDiagnostics(ctx)
    await send('不要读取页面源码，请汇总结果')
    await vi.waitFor(() => expect(records().at(-1)?.data.reason).toBe(reason))
    expect(entries).toHaveLength(1)
    expect(entries[0]).toContain('result=' + reason)
    expect(entries[0]).toContain('surfaceMessages=0')
    expect(entries[0]).not.toMatch(/private|页面源码|createSurface/)
  })

  it('distinguishes source access restrictions from literal code deliverables', () => {
    expect(requestsLiteralOutput('不要读取页面源码')).toBe(false)
    expect(requestsLiteralOutput('请给出完整的源代码')).toBe(true)
    expect(requestsLiteralOutput('Do not read page source code')).toBe(false)
    expect(requestsLiteralOutput('Return the full source code')).toBe(true)
  })

  it('跳过纯文本、源码要求和代码围栏中的示例表格', async () => {
    const { send, adapter, records } = await createSession([table, table, '~~~md\n' + table + '\n~~~'])
    await send('以纯文本回复')
    await send('只返回 Markdown 源码')
    await send('演示语法')
    expect(adapter.requests).toHaveLength(3)
    expect(records()).toEqual([])
  })

  it('混合内容使用自动提示，界面模型可拒绝转换', async () => {
    const reply = '## 天气\n' + table + '\n## 出行\n带伞'
    const { send, adapter, records } = await createSession([reply, lines({ type: 'meta', shouldRender: false })])
    await send('天气和出行建议')
    await vi.waitFor(() => expect(records().at(-1)?.data.reason).toBe('sidecar_declined_render'))
    expect(JSON.parse(adapter.requests[1].messages[0].content[0].text).hint).toBe('auto')
    expect(records().some(record => record.data.final)).toBe(false)
  })
})

it('switches generation live and preserves earlier surfaces', async () => {
  const { send, generation, records, adapter, agent } = await createSession([
    'First', lines(meta, create, components), '<!--ui:table-->Second', 'Third', lines(meta, create, components),
  ])
  await send('First question<lens>Show a card</lens>')
  await vi.waitFor(() => expect(records().at(-1)?.data.phase).toBe('settled'))
  const previous = records()
  await generation(false)
  await send('<lens>Update the first card</lens>')
  await send('Second question<lens>Show a table</lens>')
  expect(JSON.stringify(adapter.requests[2].messages)).toContain('dsh-lens:awareness no longer apply')
  expect(adapter.requests).toHaveLength(3)
  expect(JSON.stringify(adapter.requests[2].messages)).not.toContain('Show a table')
  expect(records()).toEqual(previous)
  expect(replay(await agent.session.readEvents()).get(1).steps[0].data.get('lens-surface')).toBeDefined()
  await generation(true)
  await send('Third question<lens>Show a card</lens>')
  await vi.waitFor(() => expect(adapter.requests).toHaveLength(5))
})
