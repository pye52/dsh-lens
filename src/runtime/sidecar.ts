import type { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import type { startDiagnostics } from './logger.js'
import { applyA2UIMessage, createEmptySurfaceState, type SurfaceState } from '../shared/reducer.js'
import { isRecord, parseComponentsWithDiagnostics, validateA2UIMessage, validateSidecarMeta } from '../shared/schema.js'
import type {
  A2UIMessage,
  LensConfig,
  LensHintType,
  LensSkillMode,
  LensSurfaceEvent,
  SidecarMetaFrame,
} from '../shared/types.js'
import { buildOfficialMessage } from '../shared/official.js'
import { buildSidecarSystemPrompt } from './prompts.js'
import { IncrementalLineExtractor } from './stream-parser.js'

export interface SidecarLlmClient {
  streamText(params: {
    provider?: string
    model?: string
    reasoningEffort?: ReasoningEffortId
    system: string
    user: string
    signal: AbortSignal
    diagnostics?: ReturnType<typeof startDiagnostics>
  }): AsyncIterable<string>
}

export type SidecarOutputChunk =
  | { kind: 'meta'; meta: SidecarMetaFrame }
  | { kind: 'a2ui'; surfaceId: string; message: A2UIMessage }

const RECOVERABLE_REPAIR_ERRORS = new Set([
  'invalid_surface_components',
  'missing_surface_root',
  'unknown_surface',
])

export class LensSidecar {
  private readonly surfaces = new Map<string, SurfaceState>()

  constructor(
    private readonly llm: SidecarLlmClient,
    private readonly config: LensConfig,
  ) {}

  get activeSurfaceCount(): number {
    return this.surfaces.size
  }

  snapshot(surfaceId: string) {
    const state = this.surfaces.get(surfaceId)
    if (!state) return {}
    return { snapshot: state.snapshot, selectionPaths: state.selectionPaths }
  }

  hydrateFromLog(events: readonly LensSurfaceEvent[]): void {
    this.surfaces.clear()
    const batches = new Map<string, A2UIMessage[]>()
    for (const evt of events) {
      const key = JSON.stringify([evt.turn, evt.step, evt.surfaceId])
      const batch = batches.get(key) ?? []
      batch.push(...evt.messages)
      if (!evt.final) {
        batches.set(key, batch)
        continue
      }
      batches.delete(key)
      this.applyBatch(evt.surfaceId, batch, evt)
    }
  }

  async *transform(input: {
    userQuery: string
    lensInstructions?: string
    updateOnly?: boolean
    assistantText: string
    hint: LensHintType
    skillMode?: LensSkillMode
    sidecarRepair?: boolean
    provider?: string
    model?: string
    reasoningEffort?: ReasoningEffortId
    signal: AbortSignal
    diagnostics?: ReturnType<typeof startDiagnostics>
  }): AsyncGenerator<SidecarOutputChunk> {
    const system = buildSidecarSystemPrompt({
      hint: input.hint,
      skillMode: input.skillMode ?? this.config.skillMode,
    })
    const basePayload = {
      hint: input.hint,
      userQuery: input.userQuery,
      assistantText: input.assistantText,
      lensInstructions: input.lensInstructions,
      updateOnly: input.updateOnly,
      activeSurfaces: Array.from(this.surfaces.values(), state => ({
        surfaceId: state.surfaceId,
        componentIds: [...state.components.keys()],
        dataModel: state.dataModel,
        ...(input.lensInstructions ? { components: [...state.components.values()] } : {}),
      })),
    }

    const allowRepair =
      (input.sidecarRepair ?? this.config.sidecarRepair ?? true) && !input.updateOnly

    const runAttempt = async function* (
      self: LensSidecar,
      userPayload: string,
      capture: {
        raw: string
        detail: string
        pending: A2UIMessage[]
        emittedSurfaceId?: string
        invalidIds: string[]
      },
      isRepair = false,
      forceSurfaceId?: string,
    ): AsyncGenerator<SidecarOutputChunk> {
      const stream = self.llm.streamText({
        provider: input.provider ?? self.config.sidecarProvider,
        model: input.model ?? self.config.sidecarModel,
        reasoningEffort: input.reasoningEffort,
        system,
        user: userPayload,
        signal: input.signal,
        diagnostics: input.diagnostics,
      })

      let lineBuffer = ''
      let gotMeta = false
      const extractor = new IncrementalLineExtractor()

      const processLine = (
        rawLine: string,
        streamedState?: { hasEmitted: boolean; emittedIds: ReadonlySet<string> },
      ): { chunks: SidecarOutputChunk[]; stop?: boolean } => {
        const line = rawLine.trim()
        if (!line || line.startsWith('```')) return { chunks: [] }

        const parsed = safeParseJson(line)
        input.diagnostics?.jsonLine(parsed !== undefined)
        if (parsed === undefined) return { chunks: [] }

        if (!gotMeta) {
          const meta = validateSidecarMeta(parsed)
          if (meta) {
            gotMeta = true
            return { chunks: [{ kind: 'meta', meta }], stop: !meta.shouldRender }
          }
        }

        if (!gotMeta) return { chunks: [] }
        const msg = validateA2UIMessage(parsed)
        if (!msg && isRecord(parsed) && ('createSurface' in parsed || 'updateComponents' in parsed)) {
          const rawComps = isRecord(parsed)
            ? isRecord(parsed.createSurface)
              ? parsed.createSurface.components
              : isRecord(parsed.updateComponents)
                ? parsed.updateComponents.components
                : undefined
            : undefined
          if (Array.isArray(rawComps)) {
            const diag = parseComponentsWithDiagnostics(rawComps)
            if (diag.dropped.length) {
              capture.detail = diag.dropped
                .map(d => `${d.id ?? `#${d.index}`}(${d.component ?? '?'}): ${d.reason}`)
                .join('; ')
            }
          }
          throw new Error('invalid_surface_components')
        }
        if (msg) {
          if (input.updateOnly && ('createSurface' in msg || 'deleteSurface' in msg)) {
            throw new Error('update_only')
          }
          let outMsg = msg
          const rawComps = isRecord(parsed)
            ? isRecord(parsed.createSurface)
              ? parsed.createSurface.components
              : isRecord(parsed.updateComponents)
                ? parsed.updateComponents.components
                : undefined
            : undefined
          const msgComps = 'createSurface' in outMsg
            ? outMsg.createSurface.components
            : 'updateComponents' in outMsg
              ? outMsg.updateComponents.components
              : undefined
          if (Array.isArray(rawComps) && Array.isArray(msgComps) && rawComps.length > msgComps.length) {
            const diag = parseComponentsWithDiagnostics(rawComps)
            for (const d of diag.dropped) {
              if (d.reason === 'invalid_component_id') {
                capture.invalidIds.push(d.id ?? `#${d.index}`)
              }
            }
          }
          if (forceSurfaceId && extractSurfaceId(outMsg) !== forceSurfaceId) {
            outMsg = rewriteSurfaceId(outMsg, forceSurfaceId)
          }
          const surfaceId = extractSurfaceId(outMsg)
          capture.emittedSurfaceId ??= surfaceId
          capture.pending.push(outMsg)

          if (!streamedState?.hasEmitted) {
            return { chunks: [{ kind: 'a2ui', surfaceId, message: outMsg }] }
          }

          const reconciliation: SidecarOutputChunk[] = []
          if (Array.isArray(msgComps)) {
            const remaining = msgComps.filter(c => !streamedState.emittedIds.has(c.id))
            if (remaining.length > 0) {
              reconciliation.push({
                kind: 'a2ui',
                surfaceId,
                message: {
                  version: '1.0',
                  updateComponents: { surfaceId, components: remaining },
                },
              })
            }
          }
          if (
            'createSurface' in outMsg &&
            outMsg.createSurface.dataModel &&
            Object.keys(outMsg.createSurface.dataModel).length > 0
          ) {
            reconciliation.push({
              kind: 'a2ui',
              surfaceId,
              message: {
                version: '1.0',
                updateDataModel: {
                  surfaceId,
                  path: '/',
                  value: outMsg.createSurface.dataModel,
                },
              },
            })
          }
          return { chunks: reconciliation }
        }
        return { chunks: [] }
      }

      for await (const chunk of stream) {
        if (input.signal.aborted) return
        if (capture.raw.length < 8000) capture.raw += chunk
        lineBuffer += chunk
        let nl = lineBuffer.indexOf('\n')
        while (nl !== -1) {
          const line = lineBuffer.slice(0, nl)
          lineBuffer = lineBuffer.slice(nl + 1)
          nl = lineBuffer.indexOf('\n')
          const streamedState = extractor.hasEmitted
            ? { hasEmitted: true, emittedIds: new Set(extractor.emittedComponentIds) }
            : undefined
          const res = processLine(line, streamedState)
          extractor.reset()
          for (const outChunk of res.chunks) yield outChunk
          if (res.stop) return
        }
        if (gotMeta && !input.updateOnly && lineBuffer.length > 0) {
          const partials = extractor.feed(lineBuffer)
          for (let partialMsg of partials) {
            if (forceSurfaceId && extractSurfaceId(partialMsg) !== forceSurfaceId) {
              partialMsg = rewriteSurfaceId(partialMsg, forceSurfaceId)
            }
            const surfaceId = extractSurfaceId(partialMsg)
            capture.emittedSurfaceId ??= surfaceId
            yield { kind: 'a2ui', surfaceId, message: partialMsg }
          }
        }
      }

      if (input.signal.aborted) return
      const tail = lineBuffer.trim()
      if (tail) {
        const streamedState = extractor.hasEmitted
          ? { hasEmitted: true, emittedIds: new Set(extractor.emittedComponentIds) }
          : undefined
        const res = processLine(tail, streamedState)
        extractor.reset()
        for (const outChunk of res.chunks) yield outChunk
      }

      if (input.signal.aborted) return
      if (!isRepair && allowRepair && capture.invalidIds.length > 0) {
        capture.detail = `Invalid component IDs (must use letters, digits, underscores only): ${capture.invalidIds.join(', ')}`
        throw new Error('invalid_surface_components')
      }
      if (!capture.pending.length) return
      const id = extractSurfaceId(capture.pending[0])
      const current = self.surfaces.get(id)
      const created = capture.pending.find(msg => 'createSurface' in msg)
      if (!created && !current) throw new Error('unknown_surface')
      if (created) {
        const root = created.createSurface.root ?? 'root'
        const hasRoot = capture.pending.some(message => {
          if ('createSurface' in message) return message.createSurface.components?.some(c => c.id === root)
          if ('updateComponents' in message) return message.updateComponents.components.some(c => c.id === root)
          return false
        })
        if (!hasRoot) {
          capture.detail = `missing root component with id "${root}"`
          throw new Error('missing_surface_root')
        }
      }
      self.applyBatch(id, capture.pending)
    }

    const firstCapture: {
      raw: string
      detail: string
      pending: A2UIMessage[]
      emittedSurfaceId?: string
      invalidIds: string[]
    } = { raw: '', detail: '', pending: [], invalidIds: [] }
    try {
      yield* runAttempt(this, JSON.stringify(basePayload), firstCapture, false)
    } catch (err) {
      const code = err instanceof Error ? err.message : ''
      if (!allowRepair || input.signal.aborted || !RECOVERABLE_REPAIR_ERRORS.has(code)) {
        throw err
      }
      const requiredSurfaceId = firstCapture.emittedSurfaceId
      const repairInstruction = requiredSurfaceId
        ? `Fix the structural/schema error above and output complete corrected compact single-line JSONL starting with {"type":"meta",...}. Reuse surfaceId "${requiredSurfaceId}".`
        : 'Fix the structural/schema error above and output complete corrected compact single-line JSONL starting with {"type":"meta",...}.'
      const repairPayload = JSON.stringify({
        ...basePayload,
        repairError: {
          code,
          detail: firstCapture.detail || code,
          ...(requiredSurfaceId ? { requiredSurfaceId } : {}),
          previousOutput: firstCapture.raw.slice(0, 4000),
          instruction: repairInstruction,
        },
      })
      const repairCapture: {
        raw: string
        detail: string
        pending: A2UIMessage[]
        emittedSurfaceId?: string
        invalidIds: string[]
      } = { raw: '', detail: '', pending: [], invalidIds: [] }
      yield* runAttempt(this, repairPayload, repairCapture, true, requiredSurfaceId)
    }
  }

  private applyBatch(id: string, messages: readonly A2UIMessage[], replay?: LensSurfaceEvent): void {
    const current = this.surfaces.get(id)
    const state = current
      ? { ...current, components: new Map(current.components) }
      : createEmptySurfaceState(id)
    for (const message of messages) applyA2UIMessage(state, message)
    if (!state.rootId) {
      this.surfaces.delete(id)
      return
    }
    if (replay) {
      state.snapshot = replay.snapshot
      state.selectionPaths = replay.selectionPaths
    } else {
      const built = buildOfficialMessage(state)
      if (!built) throw new Error('invalid_surface_components')
      state.snapshot = built.message
      state.selectionPaths = [...built.selections]
    }
    this.surfaces.set(id, state)
  }
}

function safeParseJson(line: string): unknown {
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

function extractSurfaceId(msg: A2UIMessage): string {
  if ('createSurface' in msg) return msg.createSurface.surfaceId
  if ('updateComponents' in msg) return msg.updateComponents.surfaceId
  if ('updateDataModel' in msg) return msg.updateDataModel.surfaceId
  return msg.deleteSurface.surfaceId
}

function rewriteSurfaceId(msg: A2UIMessage, surfaceId: string): A2UIMessage {
  if ('createSurface' in msg) return { ...msg, createSurface: { ...msg.createSurface, surfaceId } }
  if ('updateComponents' in msg) return { ...msg, updateComponents: { ...msg.updateComponents, surfaceId } }
  if ('updateDataModel' in msg) return { ...msg, updateDataModel: { ...msg.updateDataModel, surfaceId } }
  return { ...msg, deleteSurface: { ...msg.deleteSurface, surfaceId } }
}
