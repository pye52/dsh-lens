import { getByJsonPointer, setByJsonPointer } from './schema.js'
import { MVP_CATALOG_ID, type A2UIComponentNode, type A2UIMessage, type OfficialSnapshot } from './types.js'

export interface SurfaceState {
  surfaceId: string
  catalogId: string
  rootId: string | null
  components: Map<string, A2UIComponentNode>
  dataModel: Record<string, unknown>
  final: boolean
  snapshot?: OfficialSnapshot
  selectionPaths?: string[]
  submittedSummary?: string
}

export function createEmptySurfaceState(surfaceId = ''): SurfaceState {
  return {
    surfaceId,
    catalogId: MVP_CATALOG_ID,
    rootId: null,
    components: new Map(),
    dataModel: {},
    final: false,
  }
}

export function applyA2UIMessage(state: SurfaceState, msg: A2UIMessage): string[] {
  if ('createSurface' in msg) {
    state.surfaceId = msg.createSurface.surfaceId
    state.catalogId = msg.createSurface.catalogId
    state.rootId = msg.createSurface.root ?? 'root'
    state.components = new Map()
    state.dataModel = msg.createSurface.dataModel ?? {}
    if (msg.createSurface.components) {
      for (const comp of msg.createSurface.components) {
        state.components.set(comp.id, comp)
      }
    }
    return ['/', '/__tree__']
  }

  if ('updateComponents' in msg) {
    for (const comp of msg.updateComponents.components) {
      state.components.set(comp.id, comp)
    }
    return ['/__tree__']
  }

  if ('updateDataModel' in msg) {
    const path = msg.updateDataModel.path ?? '/'
    state.dataModel = setByJsonPointer(state.dataModel, path, msg.updateDataModel.value)
    return [path]
  }

  if ('deleteSurface' in msg) {
    state.components = new Map()
    state.rootId = null
    return ['/', '/__tree__']
  }

  return []
}

type Listener = () => void

/**
 * Lightweight store with requestAnimationFrame batching and JSON Pointer scoped subscriptions.
 */
export class SurfaceStore {
  private state: SurfaceState
  private pending: A2UIMessage[] = []
  private rafScheduled = false
  private metaListeners = new Set<Listener>()
  private pathListeners = new Map<string, Set<Listener>>()
  private version = 0

  constructor(initial: string | Readonly<SurfaceState> = '') {
    this.state = typeof initial === 'string' ? createEmptySurfaceState(initial) : { ...initial }
  }

  enqueue(messages: A2UIMessage[], final = false): void {
    this.pending.push(...messages)
    if (final) this.state.final = true
    this.scheduleFlush()
  }

  setLocalData(path: string, value: unknown): void {
    this.state.dataModel = setByJsonPointer(this.state.dataModel, path, value)
    this.version++
    this.notifyPaths([path])
  }

  markSubmitted(summary: string | undefined): void {
    this.state.submittedSummary = summary
    this.version++
    for (const cb of this.metaListeners) cb()
  }

  getSnapshot(): SurfaceState {
    return this.state
  }

  getVersion(): number {
    return this.version
  }

  getPathValue(path: string): unknown {
    return getByJsonPointer(this.state.dataModel, path)
  }

  subscribeMeta(cb: Listener): () => void {
    this.metaListeners.add(cb)
    return () => this.metaListeners.delete(cb)
  }

  subscribePath(path: string, cb: Listener): () => void {
    let set = this.pathListeners.get(path)
    if (!set) {
      set = new Set()
      this.pathListeners.set(path, set)
    }
    set.add(cb)
    return () => {
      set?.delete(cb)
      if (set?.size === 0) this.pathListeners.delete(path)
    }
  }

  flushSync(): void {
    this.rafScheduled = false
    if (this.pending.length === 0) {
      for (const cb of this.metaListeners) cb()
      return
    }
    const batch = this.pending.splice(0, this.pending.length)
    const dirty = new Set<string>()
    for (const msg of batch) {
      for (const p of applyA2UIMessage(this.state, msg)) dirty.add(p)
    }
    this.version++
    this.notifyPaths([...dirty])
    for (const cb of this.metaListeners) cb()
  }

  private scheduleFlush(): void {
    if (this.rafScheduled) return
    this.rafScheduled = true
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => this.flushSync())
    } else {
      queueMicrotask(() => this.flushSync())
    }
  }

  private notifyPaths(dirtyPaths: string[]): void {
    const notifyAll = dirtyPaths.includes('/')
    for (const [subPath, listeners] of this.pathListeners) {
      const hit =
        notifyAll ||
        dirtyPaths.some((d) => d === subPath || d.startsWith(`${subPath}/`) || subPath.startsWith(`${d}/`))
      if (hit) {
        for (const cb of listeners) cb()
      }
    }
  }
}
