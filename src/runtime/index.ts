import type { Context, Volatile } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import type { Agent, AssistantStreamFrame } from '@deepseek-ai/dsh-agent'
import type { LlmRuntime, StreamChunk } from '@deepseek-ai/dsh-llm'
import type {
  PluginRecordMap,
  Session,
  SessionEvent,
  SessionId,
} from '@deepseek-ai/dsh-session'
import { appendPluginRecord, pluginRecordOf } from '@deepseek-ai/dsh-session-store'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { parseUiHintPrefix, validateLensSurfaceEvent } from '../shared/schema.js'
import {
  type A2UIMessage,
  DEFAULT_LENS_CONFIG,
  LENS_EVENT_TYPES,
  type LensConfig,
  type LensEventType,
  type LensDisplayOverrideEvent,
  type LensStatusEvent,
  type LensSurfaceEvent,
} from '../shared/types.js'
import { presentedImageTurn, requestsLiteralOutput, structuredHint } from './structured.js'
import { StreamLensGate } from './gate.js'
import { startDiagnostics } from './logger.js'
import { splitLensInput } from './instructions.js'
import { MAIN_AGENT_LENS_PROMPT } from './prompts.js'
import { LensSidecar, type SidecarLlmClient } from './sidecar.js'

declare module '@deepseek-ai/dsh-session/types' {
  interface PluginRecordMap {
    'plugin:dsh-lens/status': LensStatusEvent
    'plugin:dsh-lens/surface': LensSurfaceEvent
    'plugin:dsh-lens/display-override': LensDisplayOverrideEvent
  }
}

export const name = 'dsh-lens'

export const inject = ['systemPrompt', 'agents', 'sessions', 'llm'] as const

export const Config = Schema.object({
  renderer: Schema.union(['official-shadow', 'native-light']).default(DEFAULT_LENS_CONFIG.renderer),
  generationEnabled: Schema.boolean().default(true).volatile(),
  enabled: Schema.boolean().default(DEFAULT_LENS_CONFIG.enabled),
  fallbackTimeoutMs: Schema.number().min(1000).default(DEFAULT_LENS_CONFIG.fallbackTimeoutMs),
  probeMaxChars: Schema.number().min(8).default(DEFAULT_LENS_CONFIG.probeMaxChars),
  passthroughMaxChars: Schema.number().min(0).default(DEFAULT_LENS_CONFIG.passthroughMaxChars),
  sidecarProvider: Schema.string(),
  sidecarModel: Schema.string(),
})

type AppendRecord = <K extends LensEventType>(
  session: Session,
  type: K,
  data: NoInfer<PluginRecordMap[K]>,
) => void

interface ActiveAttempt {
  readonly attemptId?: string
  task?: Promise<void>
  readonly turn: number
  readonly step: number
  readonly gate: StreamLensGate
  committedSeq?: number
}

function createSidecarLlmClient(llm: LlmRuntime, sessionId: SessionId): SidecarLlmClient {
  return {
    async *streamText(params): AsyncGenerator<string> {
      if (!params.provider || !params.model) {
        throw new Error('dsh-lens: missing provider or model for sidecar LLM call')
      }
      const stream: AsyncIterable<StreamChunk> = llm.stream({
        provider: params.provider,
        model: params.model,
        system: params.system,
        messages: [
          {
            role: 'user',
            content: [{ type: 'text', text: params.user }],
          },
        ],
        signal: params.signal,
        sessionId,
      })

      for await (const chunk of stream) {
        if (params.signal.aborted) return
        params.diagnostics?.record(chunk)
        if (chunk.type === 'text-delta') {
          yield chunk.text
        } else if (chunk.type === 'finish') {
          if (chunk.reason.kind === 'error') {
            throw new Error(chunk.reason.failure.message || 'sidecar_llm_error')
          }
          if (chunk.reason.kind === 'aborted') {
            throw new Error(chunk.reason.failure.message || 'sidecar_llm_aborted')
          }
        }
      }
    },
  }
}

function resolveSidecarRoute(
  agent: Agent,
  config: LensConfig,
): { provider: string; model: string } | null {
  const headerConfig = agent.session.requestHeader()?.config
  const selected = agent.model.current()
  const baseProvider = headerConfig?.provider ?? selected?.provider ?? agent.options.provider
  const baseModel = headerConfig?.model ?? selected?.model ?? agent.options.model

  let provider = config.sidecarProvider ?? baseProvider
  let model = config.sidecarModel ?? baseModel

  if (!config.sidecarProvider && config.sidecarModel && config.sidecarModel.includes('/')) {
    const slash = config.sidecarModel.indexOf('/')
    provider = config.sidecarModel.slice(0, slash)
    model = config.sidecarModel.slice(slash + 1)
  }

  if (!provider || !model) return null
  return { provider, model }
}

function extractLatestUserQuery(session: Session): string {
  const messages = session.deriveMessages()
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i]
    // The host appends environment and time context with the same role as the user input.
    if (msg.role !== 'user' || msg.source.kind !== 'user') continue
    return msg.content.filter(block => block.type === 'text').map(block => block.text).join('\n').trim()
  }
  return ''
}

function interceptCommittedReply(
  gate: StreamLensGate,
  event: SessionEvent | undefined,
  explicit: string | undefined,
  presentedImage: boolean,
  session: Session,
): string | undefined {
  if (event?.type !== 'assistant/message' || event.data.interrupted) return
  const blocks = event.data.message.content
  if (blocks.some(block => block.type === 'tool-call')) return
  const text = blocks.filter(block => block.type === 'text').map(block => block.text).join('')
  if (explicit) {
    const prefix = parseUiHintPrefix(text)
    gate.intercept(prefix?.rest ?? text, prefix?.hint)
    return
  }

  const hasImage = presentedImage || blocks.some(block => block.type === 'image')
  const hint = structuredHint(text, hasImage)
  if (!hint) return
  const query = extractLatestUserQuery(session)
  if (requestsLiteralOutput(query)) return
  gate.intercept(text, hint)
  return query
}

function extractSurfaceEventsFromLog(events: readonly SessionEvent[]): LensSurfaceEvent[] {
  const result: LensSurfaceEvent[] = []
  for (const event of events) {
    const record = pluginRecordOf(event)
    if (record?.type !== LENS_EVENT_TYPES.surface) continue
    const validated = validateLensSurfaceEvent(record.data)
    if (validated) result.push(validated)
  }
  return result
}

type RuntimeConfig = Partial<LensConfig> & { generationEnabled: Volatile<boolean> }

export function apply(ctx: Context, rawConfig: RuntimeConfig): void {
  const { generationEnabled, ...options } = rawConfig
  const config: LensConfig = { ...DEFAULT_LENS_CONFIG, ...options }
  if (!config.enabled) return

  const sidecars = new Map<SessionId, LensSidecar>()
  const hydratedSessions = new Set<SessionId>()
  const activeAttempts = new Map<SessionId, ActiveAttempt>()
  const instructions = new Map<SessionId, string>()
  const imageTurns = new Map<SessionId, number>()
  const inFlightPipelines = new Set<Promise<void>>()

  const appendRecord: AppendRecord = (session, type, data) => {
    if (ctx.sessions.get(session.id) !== session) return
    appendPluginRecord(session, type, data)
  }

  const publishStatus = (session: Session, status: LensStatusEvent): void => {
    try {
      appendRecord(session, LENS_EVENT_TYPES.status, status)
    } catch (error) {
      ctx.logger.warn('界面状态写入失败 %s', String(error))
    }
  }

  const getOrCreateSidecar = (sessionId: SessionId): LensSidecar => {
    let sc = sidecars.get(sessionId)
    if (!sc) {
      sc = new LensSidecar(createSidecarLlmClient(ctx.llm, sessionId), config)
      sidecars.set(sessionId, sc)
    }
    return sc
  }

  const hydrateSessionSidecar = async (session: Session): Promise<void> => {
    if (hydratedSessions.has(session.id)) return
    hydratedSessions.add(session.id)
    try {
      const events = await session.readEvents()
      if (ctx.sessions.get(session.id) !== session) return
      const surfaceEvents = extractSurfaceEventsFromLog(events)
      if (surfaceEvents.length > 0) {
        const sc = getOrCreateSidecar(session.id)
        sc.hydrateFromLog(surfaceEvents)
      }
    } catch (error) {
      ctx.logger.warn('dsh-lens: failed to hydrate sidecar for session %s: %s', session.id, String(error))
    }
  }

  const cleanupSession = (sessionId: SessionId): void => {
    activeAttempts.get(sessionId)?.gate.dispose()
    activeAttempts.delete(sessionId)
    instructions.delete(sessionId)
    imageTurns.delete(sessionId)
    sidecars.delete(sessionId)
    hydratedSessions.delete(sessionId)
  }

  ctx.systemPrompt.section({
    name: 'dsh-lens:awareness',
    order: 9500,
    text: () => generationEnabled.get() ? MAIN_AGENT_LENS_PROMPT : '',
    interpolate: false,
  })

  // 2. Hydrate resumed/existing root sessions so cross-turn updateDataModel works across reloads
  ctx.on('agent/created', async ({ agent }) => {
    if (agent.session.header.origin === 'subagent') return
    if (agent.session.seq > 0) {
      await hydrateSessionSidecar(agent.session)
    }
    return undefined
  })

  for (const session of ctx.sessions.list()) {
    if (session.header.origin !== 'subagent' && session.seq > 0) {
      void hydrateSessionSidecar(session)
    }
  }

  // 3. Clean up per-session sidecar & in-flight gate on session/agent disposal or plugin unload
  ctx.on('session/disposed', (session: Session) => {
    cleanupSession(session.id)
  })

  ctx.on('agent/disposed', ({ agent }) => {
    cleanupSession(agent.id)
  })

  ctx.effect(() => async () => {
    for (const attempt of activeAttempts.values()) {
      attempt.gate.dispose()
    }
    activeAttempts.clear()
    instructions.clear()
    imageTurns.clear()
    sidecars.clear()
    hydratedSessions.clear()
    await Promise.allSettled([...inFlightPipelines])
  }, 'dsh-lens: teardown')

  const beginAttempt = (session: Session, turn: number, step: number, attemptId?: string): ActiveAttempt => {
    const previous = activeAttempts.get(session.id)
    if (previous?.gate.currentPhase === 'intercepted') previous.gate.triggerFallback('superseded')
    previous?.gate.dispose()

    const gate = new StreamLensGate(config, {
      onPassText() {},
      onInterceptStart(hint) {
        publishStatus(session, { turn, step, phase: 'streaming', renderer: config.renderer, hint })
      },
      onFallback(_text, reason) {
        const seq = active.committedSeq
        publishStatus(session, {
          turn, step, phase: 'fallback', reason,
          ...(seq !== undefined ? { targetMessageSeq: seq } : {}),
        })
      },
    })
    const active: ActiveAttempt = { turn, step, gate, attemptId }
    activeAttempts.set(session.id, active)
    return active
  }

  const transform = (
    agent: Agent, active: ActiveAttempt, lensInstructions?: string, query?: string,
  ) => {
    const { session } = agent
    const route = resolveSidecarRoute(agent, config)
    if (!route) {
      active.gate.triggerFallback('sidecar_model_unavailable')
      activeAttempts.delete(session.id)
      return
    }

    const replyOnly = lensInstructions?.startsWith('@reply-only\n')
    if (replyOnly) lensInstructions = lensInstructions?.slice('@reply-only\n'.length)
    const task = runSidecarPipeline({
      session,
      active,
      userQuery: replyOnly || active.committedSeq === undefined ? '' : query ?? extractLatestUserQuery(session),
      lensInstructions,
      ...route,
      logger: ctx.logger,
      sidecar: getOrCreateSidecar(session.id),
      config,
      appendRecord,
    }).finally(() => {
      if (activeAttempts.get(session.id) === active) activeAttempts.delete(session.id)
      inFlightPipelines.delete(task)
    })
    active.task = task
    inFlightPipelines.add(task)
    return task
  }

  const updateSurface = async (agent: Agent, turn: number, text: string, signal: AbortSignal) => {
    const { session } = agent
    await activeAttempts.get(session.id)?.task
    if (signal.aborted) return
    if (!getOrCreateSidecar(session.id).activeSurfaceCount) {
      publishStatus(session, { turn, step: 0, phase: 'fallback', reason: 'no_surface' })
      return
    }

    const active = beginAttempt(session, turn, 0)
    const cancel = () => active.gate.dispose()
    signal.addEventListener('abort', cancel, { once: true })
    active.gate.intercept('')
    await transform(agent, active, text)
    signal.removeEventListener('abort', cancel)
  }

  ctx.on('session/event', (session, event) => {
    if (event.type === 'turn/end') {
      instructions.delete(session.id)
      imageTurns.delete(session.id)
    }
    const turn = presentedImageTurn(event)
    if (turn !== undefined) imageTurns.set(session.id, turn)
  })

  ctx.on('agent/pre-step', async ({ agent, messages, turn, step, signal }, next) => {
    const { session } = agent
    if (session.header.origin === 'subagent') return next()
    const input = splitLensInput(messages)
    if (!input) return next()
    if (input === 'invalid') {
      publishStatus(session, { turn, step: 0, phase: 'fallback', reason: 'invalid_instructions' })
      return { kind: 'reject' }
    }

    // Replace entries in the shared handler array to preserve the original inbox records.
    messages.splice(0, messages.length, ...input.messages)
    const decision = await next()
    if (decision.kind === 'reject' || signal.aborted) return decision

    if (step === 1 && !messages.length) {
      // UI-only updates have no assistant message. Record them at step zero to avoid an empty model request.
      if (generationEnabled.get() && input.instructions) {
        await updateSurface(agent, turn, input.instructions, signal)
      }
      return { ...decision, messages: [] }
    }

    if (generationEnabled.get() && input.instructions) {
      const current = instructions.get(session.id)
      instructions.set(session.id, current ? current + '\n' + input.instructions : input.instructions)
    }
    return decision
  }, { prepend: true })

  ctx.on('agent/assistant-stream', ({ agent, frame }: { agent: Agent; frame: AssistantStreamFrame }) => {
    const { session } = agent
    if (session.header.origin === 'subagent') return
    if (frame.type === 'start') {
      if (!generationEnabled.get()) return
      beginAttempt(session, frame.turn, frame.step, String(frame.attemptId))
      return
    }

    const active = activeAttempts.get(session.id)
    if (!active || active.attemptId !== String(frame.attemptId)) return
    const { gate } = active
    const explicit = instructions.get(session.id)
    if (frame.type === 'chunk') {
      if (explicit) return
      const { chunk } = frame
      if (chunk.type === 'tool-call-delta' || (chunk.type === 'block-start' && chunk.blockType === 'tool-call')) {
        gate.onToolCall()
      } else if (chunk.type === 'text-delta') {
        gate.onTextDelta(chunk.text)
      }
      return
    }

    const { outcome } = frame
    if (outcome.kind === 'committed' && outcome.eventType === 'assistant/message') {
      active.committedSeq = Number(outcome.seq)
      let query: string | undefined
      if (gate.currentPhase !== 'intercepted' && gate.currentPhase !== 'fallback') {
        query = interceptCommittedReply(
          gate, session.eventAt(outcome.seq), explicit, imageTurns.get(session.id) === active.turn, session,
        )
      }
      if (gate.currentPhase === 'intercepted') {
        void transform(agent, active, explicit, query)
        return
      }
    } else if (gate.currentPhase === 'intercepted') {
      gate.triggerFallback('assistant_attempt_not_committed')
    }
    gate.dispose()
    activeAttempts.delete(session.id)
  })
}

async function runSidecarPipeline(params: {
  session: Session
  active: ActiveAttempt
  userQuery: string
  lensInstructions?: string
  provider: string
  model: string
  logger: Context['logger']
  sidecar: LensSidecar
  config: LensConfig
  appendRecord: AppendRecord
}): Promise<void> {
  const { session, active, userQuery, lensInstructions, provider, model } = params
  const { sidecar, config, appendRecord } = params
  const { turn, step, gate, committedSeq: targetMessageSeq } = active
  const location = targetMessageSeq === undefined ? { turn, step } : { turn, step, targetMessageSeq }
  const updateOnly = targetMessageSeq === undefined
  const patches: A2UIMessage[] = []
  const assistantText = gate.fullText
  let surfaceId: string | undefined
  let mode: 'collapse' | 'passthrough' =
    assistantText.length <= config.passthroughMaxChars ? 'passthrough' : 'collapse'
  let leadText = ''

  const diagnostics = startDiagnostics(params.logger, gate.signal, provider, model, turn, step)
  try {
    gate.startRequestTimeout()
    for await (const chunk of sidecar.transform({
      userQuery,
      lensInstructions,
      updateOnly: updateOnly ? true : undefined,
      assistantText,
      hint: gate.detectedHint,
      provider,
      model,
      signal: gate.signal,
      diagnostics,
    })) {
      if (gate.signal.aborted) return

      diagnostics?.parsed(chunk.kind)
      if (chunk.kind === 'meta') {
        if (!chunk.meta.shouldRender) {
          gate.triggerFallback('sidecar_declined_render')
          return
        }
        mode =
          assistantText.length <= config.passthroughMaxChars
            ? 'passthrough'
            : (chunk.meta.mode ?? 'collapse')
        leadText = chunk.meta.leadText ?? ''
        continue
      }

      if (surfaceId && surfaceId !== chunk.surfaceId) {
        gate.triggerFallback('multiple_surfaces')
        return
      }
      surfaceId = chunk.surfaceId
      if (updateOnly) {
        patches.push(chunk.message)
        continue
      }
      appendRecord(session, LENS_EVENT_TYPES.surface, {
        ...location,
        surfaceId: chunk.surfaceId,
        messages: [chunk.message],
        final: false,
      })
    }

    if (gate.signal.aborted) return
    if (!surfaceId) {
      gate.triggerFallback('sidecar_empty_output')
      return
    }

    const snapshot = sidecar.snapshot(surfaceId)
    if (!updateOnly) {
      appendRecord(session, LENS_EVENT_TYPES.displayOverride, {
        ...location,
        mode,
        leadText,
        originalCharCount: assistantText.length,
      })
    }
    appendRecord(session, LENS_EVENT_TYPES.surface, {
      ...location, ...snapshot, surfaceId, messages: patches, final: true,
    })
    appendRecord(session, LENS_EVENT_TYPES.status, { ...location, phase: 'settled' })
    gate.markSettled()
    diagnostics?.settled()
  } catch (err) {
    diagnostics?.failed(err)
    gate.triggerFallback(!lensInstructions && err instanceof Error ? err.message : 'sidecar_error')
  }
}
