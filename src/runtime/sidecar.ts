import type { startDiagnostics } from './logger.js'
import { applyA2UIMessage, createEmptySurfaceState, type SurfaceState } from '../shared/reducer.js'
import { isRecord, validateA2UIMessage, validateSidecarMeta } from '../shared/schema.js'
import type {
  A2UIMessage,
  LensConfig,
  LensHintType,
  LensSurfaceEvent,
  SidecarMetaFrame,
} from '../shared/types.js'
import { buildOfficialMessage } from '../shared/official.js'
import { buildSidecarSystemPrompt } from './prompts.js'

export interface SidecarLlmClient {
  streamText(params: {
    provider?: string
    model?: string
    system: string
    user: string
    signal: AbortSignal
    diagnostics?: ReturnType<typeof startDiagnostics>
  }): AsyncIterable<string>
}

export type SidecarOutputChunk =
  | { kind: 'meta'; meta: SidecarMetaFrame }
  | { kind: 'a2ui'; surfaceId: string; message: A2UIMessage }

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
    provider?: string
    model?: string
    signal: AbortSignal
    diagnostics?: ReturnType<typeof startDiagnostics>
  }): AsyncGenerator<SidecarOutputChunk> {
    const userPayload = JSON.stringify({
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
    })

    const stream = this.llm.streamText({
      provider: input.provider ?? this.config.sidecarProvider,
      model: input.model ?? this.config.sidecarModel,
      system: buildSidecarSystemPrompt(),
      user: userPayload,
      signal: input.signal,
      diagnostics: input.diagnostics,
    })

    let lineBuffer = ''
    let gotMeta = false
    const pending: A2UIMessage[] = []

    const processLine = (rawLine: string): { chunk?: SidecarOutputChunk; stop?: boolean } => {
      const line = rawLine.trim()
      if (!line || line.startsWith('```')) return {}

      const parsed = safeParseJson(line)
      input.diagnostics?.jsonLine(parsed !== undefined)
      if (parsed === undefined) return {}

      if (!gotMeta) {
        const meta = validateSidecarMeta(parsed)
        if (meta) {
          gotMeta = true
          return { chunk: { kind: 'meta', meta }, stop: !meta.shouldRender }
        }
      }

      if (!gotMeta) return {}
      const msg = validateA2UIMessage(parsed)
      if (!msg && isRecord(parsed) && ('createSurface' in parsed || 'updateComponents' in parsed)) {
        throw new Error('invalid_surface_components')
      }
      if (msg) {
        if (input.updateOnly && ('createSurface' in msg || 'deleteSurface' in msg)) {
          throw new Error('update_only')
        }
        const surfaceId = extractSurfaceId(msg)
        pending.push(msg)
        return { chunk: { kind: 'a2ui', surfaceId, message: msg } }
      }
      return {}
    }

    for await (const chunk of stream) {
      if (input.signal.aborted) return
      lineBuffer += chunk
      let nl = lineBuffer.indexOf('\n')
      while (nl !== -1) {
        const line = lineBuffer.slice(0, nl)
        lineBuffer = lineBuffer.slice(nl + 1)
        nl = lineBuffer.indexOf('\n')
        const res = processLine(line)
        if (res.chunk) yield res.chunk
        if (res.stop) return
      }
    }

    if (input.signal.aborted) return
    const tail = lineBuffer.trim()
    if (tail) {
      const res = processLine(tail)
      if (res.chunk) yield res.chunk
    }

    if (!pending.length || input.signal.aborted) return
    const id = extractSurfaceId(pending[0])
    const current = this.surfaces.get(id)
    const created = pending.find(msg => 'createSurface' in msg)
    if (!created && !current) throw new Error('unknown_surface')
    if (created) {
      const root = created.createSurface.root ?? 'root'
      const hasRoot = pending.some(message => {
        if ('createSurface' in message) return message.createSurface.components?.some(c => c.id === root)
        if ('updateComponents' in message) return message.updateComponents.components.some(c => c.id === root)
        return false
      })
      if (!hasRoot) throw new Error('missing_surface_root')
    }
    this.applyBatch(id, pending)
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
