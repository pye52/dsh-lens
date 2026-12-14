import type { ConversationNodeDefinition } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { applyA2UIMessage, createEmptySurfaceState, type SurfaceState } from '../shared/reducer.js'
import {
  validateLensDisplayOverrideEvent,
  validateLensStatusEvent,
  validateLensSurfaceEvent,
} from '../shared/schema.js'
import {
  LENS_EVENT_TYPES,
  type LensDisplayOverrideEvent,
  type LensStatusEvent,
  type LensSurfaceEvent,
} from '../shared/types.js'

export interface LensNodeData extends LensStatusEvent {
  readonly override?: LensDisplayOverrideEvent
}

export type LensTurnData = Readonly<Record<number, LensNodeData>>

declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface ConversationTurnDataMap {
    'lens-turn': LensTurnData
  }

  interface ConversationStepDataMap {
    'lens-surface': SurfaceState
  }
}

// The host reuses the same immutable event for matching, folding, and replay.
function recordReader<T>(parse: (event: { type: string; data: unknown }) => T | null) {
  const records = new WeakMap<object, T>()
  return (event: { type: string; data: unknown }) => {
    const record = records.get(event) ?? parse(event)
    if (record) records.set(event, record)
    return record
  }
}

const readTurn = recordReader<LensStatusEvent | LensDisplayOverrideEvent>(event => {
  if (event.type === LENS_EVENT_TYPES.status) return validateLensStatusEvent(event.data)
  if (event.type === LENS_EVENT_TYPES.displayOverride) return validateLensDisplayOverrideEvent(event.data)
  return null
})

interface TurnState {
  turn: number
  byStep: LensTurnData
}

function foldTurn(previous: LensTurnData, record: LensStatusEvent | LensDisplayOverrideEvent): TurnState {
  const { turn, step } = record
  const current = previous[step]
  let next: LensNodeData
  if ('mode' in record) {
    next = { ...(current ?? { turn, step, phase: 'settled' }), override: record }
  } else if (record.phase === 'streaming') {
    next = record
  } else {
    next = { ...current, ...record }
  }
  return { turn, byStep: { ...previous, [step]: next } }
}

export const lensTurnDefinition: ConversationNodeDefinition<TurnState> = {
  kind: 'lens-turn',
  target: 'chat',
  match(event) {
    const record = readTurn(event)
    return record && { id: String(record.turn), role: 'start' }
  },
  start(_, match) {
    return foldTurn({}, readTurn(match.event)!)
  },
  update(context, match) {
    return foldTurn(context.state.byStep, readTurn(match.event)!)
  },
  buildViewNode(context) {
    const status = context.state?.byStep[0]
    if (!context.start || status?.phase !== 'fallback') return null
    return {
      key: context.key,
      kind: 'lens-turn',
      id: context.id,
      target: 'chat',
      anchorSeq: context.start.event.seq,
      location: context.start.location,
      visibility: 'visible',
      groupTree: 'turn',
      data: status,
    }
  },
  buildLocationData({ state }, scope) {
    if (scope !== 'turn' || !state) return null
    return { kind: 'turn', turn: state.turn, key: 'lens-turn', value: state.byStep }
  },
}

interface SurfaceProjection {
  turn: number
  step: number
  committed?: SurfaceState
  pending: SurfaceState
  targetMessageSeq?: number
}

const readSurface = recordReader(event =>
  event.type === LENS_EVENT_TYPES.surface ? validateLensSurfaceEvent(event.data) : null,
)

function foldSurface(previous: SurfaceProjection | undefined, event: LensSurfaceEvent): SurfaceProjection {
  const { surfaceId, targetMessageSeq, final } = event
  const fresh = event.messages.some(message => 'createSurface' in message)
  const base = previous?.targetMessageSeq === targetMessageSeq ? previous?.pending : previous?.committed
  const pending = !base || fresh
    ? createEmptySurfaceState(surfaceId)
    : { ...base, components: new Map(base.components) }

  for (const message of event.messages) applyA2UIMessage(pending, message)
  pending.final = final
  pending.snapshot = event.snapshot
  pending.selectionPaths = event.selectionPaths
  return {
    turn: fresh || !previous ? event.turn : previous.turn,
    step: fresh || !previous ? event.step : previous.step,
    targetMessageSeq,
    pending,
    committed: final ? pending : previous?.committed,
  }
}

// Keep the surface on its original message and replace it only when the patch batch completes.
export const lensSurfaceDefinition: ConversationNodeDefinition<SurfaceProjection> = {
  kind: 'lens-surface',
  match(event) {
    const record = readSurface(event)
    return record && { id: record.surfaceId, role: 'start' }
  },
  start(_, match) {
    return foldSurface(undefined, readSurface(match.event)!)
  },
  update(context, match) {
    return foldSurface(context.state, readSurface(match.event)!)
  },
  publication(match) {
    return readSurface(match.event)!.final ? 'immediate' : 'animation-frame'
  },
  buildLocationData({ state }, scope) {
    if (scope !== 'step' || !state) return null
    const value = state.committed ?? state.pending
    if (!value.rootId) return null
    return { kind: 'step', turn: state.turn, step: state.step, key: 'lens-surface', value }
  },
}
