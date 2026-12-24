const MAX_ENTRIES = 64
const STORAGE_KEY = 'dsh-lens:drafts:v1'

export interface SurfaceDraft {
  dataModel?: Record<string, unknown>
  tabs?: Record<string, number>
  tableFilters?: Record<string, string>
  quiz?: Record<string, { selected: number[]; submitted: boolean }>
}

const memory = new Map<string, SurfaceDraft>()
let hydrated = false

function hydrateOnce(): void {
  if (hydrated) return
  hydrated = true
  try {
    if (typeof sessionStorage === 'undefined') return
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const entries = JSON.parse(raw) as Array<[string, SurfaceDraft]>
    if (!Array.isArray(entries)) return
    for (const [k, v] of entries.slice(-MAX_ENTRIES)) {
      if (typeof k === 'string' && v && typeof v === 'object') {
        memory.set(k, v)
      }
    }
  } catch {
    // Ignore storage unavailability / quota errors
  }
}

function persist(): void {
  try {
    if (typeof sessionStorage === 'undefined') return
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...memory.entries()]))
  } catch {
    // Ignore storage errors
  }
}

function touch(surfaceId: string, draft: SurfaceDraft): void {
  memory.delete(surfaceId)
  memory.set(surfaceId, draft)
  while (memory.size > MAX_ENTRIES) {
    const oldest = memory.keys().next().value
    if (oldest !== undefined) memory.delete(oldest)
  }
  persist()
}

export function getSurfaceDraft(surfaceId: string): SurfaceDraft | undefined {
  if (!surfaceId) return undefined
  hydrateOnce()
  return memory.get(surfaceId)
}

export function updateSurfaceDraft(
  surfaceId: string,
  updater: (current: SurfaceDraft) => SurfaceDraft,
): void {
  if (!surfaceId) return
  hydrateOnce()
  const current = memory.get(surfaceId) ?? {}
  touch(surfaceId, updater(current))
}

export function clearSurfaceDraft(surfaceId: string): void {
  if (!surfaceId) return
  hydrateOnce()
  if (memory.delete(surfaceId)) persist()
}
