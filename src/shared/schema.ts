import { parseChecks } from './checks.js'
import {
  BASIC_CATALOG_ID,
  DATA_CATALOG_ID,
  MVP_CATALOG_ID,
  MVP_COMPONENT_NAMES,
  type A2UIActionSpec,
  type A2UIBinding,
  type A2UIComponentNode,
  type A2UIMessage,
  type LensDisplayOverrideEvent,
  type LensHintType,
  type LensStatusEvent,
  type LensSurfaceEvent,
  type MvpComponentName,
  type SidecarMetaFrame,
} from './types.js'

const CATALOGS = new Set([MVP_CATALOG_ID, BASIC_CATALOG_ID, DATA_CATALOG_ID])
const COMPONENT_SET = new Set<string>(MVP_COMPONENT_NAMES)
const HINT_SET = new Set<string>(['table', 'chart', 'form', 'cards', 'checklist', 'auto'])
const HINT_REGEX = /^\s*<!--\s*ui:(table|chart|form|cards|checklist|auto)\s*-->\s*/i
const MAX_COMPONENTS_PER_BATCH = 128

export function parseUiHintPrefix(text: string): { hint: LensHintType; rest: string } | null {
  const match = HINT_REGEX.exec(text)
  if (!match) return null
  return {
    hint: match[1].toLowerCase() as LensHintType,
    rest: text.slice(match[0].length),
  }
}

export function stripUiHintPrefix(text: string): string {
  return text.replace(HINT_REGEX, '')
}

/**
 * Returns true while an in-flight prefix could still resolve into a leading `<!--ui:...-->` marker.
 * Immediately returns false if the first non-whitespace character is not `<`.
 */
export function isPotentialUiHintPrefix(text: string, maxChars = 24): boolean {
  if (parseUiHintPrefix(text) !== null) return true
  if (text.length >= maxChars) return false
  const trimmed = text.trimStart()
  if (trimmed.length === 0) return true
  if (trimmed[0] !== '<') return false
  const lower = trimmed.toLowerCase()
  const markerStart = '<!--ui:'
  if (lower.length <= markerStart.length) {
    return markerStart.startsWith(lower) || /^<!--\s*(?:u(?:i:?)?)?$/i.test(lower)
  }
  return /^<!--\s*ui:[a-z]*\s*-?-?$/i.test(lower)
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isBinding(value: unknown): value is A2UIBinding {
  return isRecord(value) && typeof value['@path'] === 'string' && value['@path'].startsWith('/')
}

export function isImagePath(path: string): boolean {
  return /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(path)
}

export interface FileReference extends Record<string, unknown> {
  path: string
  title?: string
  description?: string
}

function isFileReference(item: unknown): item is FileReference {
  if (!isRecord(item) || typeof item.path !== 'string' || !item.path.trim()) return false
  if (/^(?![a-z]:[\\/])[a-z][\w+.-]*:|^[/\\]{2}|[\x00-\x1f]/i.test(item.path)) return false
  if (item.title !== undefined && typeof item.title !== 'string') return false
  return item.description === undefined || typeof item.description === 'string'
}

export function fileReferences(node: A2UIComponentNode): FileReference[] {
  if (node.component === 'File') return [node.props as FileReference]
  return node.props!.items as FileReference[]
}

export function validateComponentNode(raw: unknown): A2UIComponentNode | null {
  if (!isRecord(raw)) return null
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > 128) return null
  if (typeof raw.component !== 'string' || !COMPONENT_SET.has(raw.component)) return null

  const node: A2UIComponentNode = {
    id: raw.id,
    component: raw.component as MvpComponentName,
  }

  const catalog = raw['@catalogId']
  if (catalog !== undefined) {
    if (typeof catalog !== 'string' || !CATALOGS.has(catalog)) return null
    node['@catalogId'] = catalog
  }
  if (raw['@checks'] !== undefined) {
    const checks = parseChecks(raw['@checks'])
    if (!checks) return null
    node['@checks'] = checks
  }

  if (Array.isArray(raw.children)) {
    const validChildren = raw.children.filter((c): c is string => typeof c === 'string' && c.length > 0)
    node.children = validChildren
  }

  if (isRecord(raw.props)) {
    node.props = raw.props
  }

  if (node.component === 'File' && !isFileReference(node.props)) return null
  if (node.component === 'ImageGallery') {
    const items = node.props?.items
    if (!Array.isArray(items) || !items.length) return null
    if (!items.every(isFileReference)) return null
    if (!items.every(item => isImagePath(item.path))) return null
  }

  if (isRecord(raw.action) && isRecord(raw.action.context)) {
    for (const value of Object.values(raw.action.context)) {
      if (isBinding(value)) continue
      if (!['string', 'number', 'boolean'].includes(typeof value)) return null
    }
  }
  if (isRecord(raw.action) && typeof raw.action.event === 'string' && raw.action.event.length > 0) {
    node.action = {
      event: raw.action.event,
      ...(typeof raw.action.label === 'string' ? { label: raw.action.label } : {}),
      ...(isRecord(raw.action.context) ? { context: raw.action.context as A2UIActionSpec['context'] } : {}),
    }
  }

  return node
}

export function validateSidecarMeta(raw: unknown): SidecarMetaFrame | null {
  if (!isRecord(raw) || raw.type !== 'meta' || typeof raw.shouldRender !== 'boolean') return null
  const mode = raw.mode === 'passthrough' ? 'passthrough' : 'collapse'
  return {
    type: 'meta',
    shouldRender: raw.shouldRender,
    mode,
    leadText: typeof raw.leadText === 'string' ? raw.leadText.trim() : '',
  }
}

function parseComponents(items: unknown[]): A2UIComponentNode[] | null {
  if (items.length > MAX_COMPONENTS_PER_BATCH) return null
  const components: A2UIComponentNode[] = []
  for (const item of items) {
    const node = validateComponentNode(item)
    if (node) components.push(node)
    else if (isRecord(item)) {
      if ('@checks' in item) return null
      if (item.component === 'ImageGallery' || item.component === 'File') return null
    }
  }
  return components
}

export function validateA2UIMessage(raw: unknown): A2UIMessage | null {
  if (!isRecord(raw)) return null

  if (isRecord(raw.createSurface)) {
    const cs = raw.createSurface
    if (typeof cs.surfaceId !== 'string' || !cs.surfaceId) return null
    if (typeof cs.catalogId !== 'string' || !CATALOGS.has(cs.catalogId)) return null
    let components: A2UIComponentNode[] | undefined
    if (Array.isArray(cs.components)) {
      const parsed = parseComponents(cs.components)
      if (!parsed) return null
      components = parsed
    }
    return {
      version: '1.0',
      createSurface: {
        surfaceId: cs.surfaceId,
        catalogId: cs.catalogId,
        root: typeof cs.root === 'string' && cs.root ? cs.root : 'root',
        ...(components ? { components } : {}),
        ...(isRecord(cs.dataModel) ? { dataModel: cs.dataModel } : {}),
      },
    }
  }

  if (isRecord(raw.updateComponents)) {
    const uc = raw.updateComponents
    if (typeof uc.surfaceId !== 'string' || !uc.surfaceId) return null
    if (!Array.isArray(uc.components)) return null
    const components = parseComponents(uc.components)
    if (!components?.length) return null
    return {
      version: '1.0',
      updateComponents: {
        surfaceId: uc.surfaceId,
        components,
      },
    }
  }

  if (isRecord(raw.updateDataModel)) {
    const ud = raw.updateDataModel
    if (typeof ud.surfaceId !== 'string' || !ud.surfaceId) return null
    if (ud.value === undefined) return null
    if (ud.path !== undefined && (typeof ud.path !== 'string' || !ud.path.startsWith('/'))) return null
    return {
      version: '1.0',
      updateDataModel: {
        surfaceId: ud.surfaceId,
        path: ud.path ?? '/',
        value: ud.value,
      },
    }
  }

  if (isRecord(raw.deleteSurface)) {
    const ds = raw.deleteSurface
    if (typeof ds.surfaceId !== 'string' || !ds.surfaceId) return null
    return {
      version: '1.0',
      deleteSurface: { surfaceId: ds.surfaceId },
    }
  }

  return null
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function validateLensStatusEvent(raw: unknown): LensStatusEvent | null {
  if (!isRecord(raw)) return null
  if (!isNonNegativeInt(raw.turn) || !isNonNegativeInt(raw.step)) return null
  if (raw.phase !== 'streaming' && raw.phase !== 'settled' && raw.phase !== 'fallback') return null
  return {
    turn: raw.turn,
    step: raw.step,
    ...(isNonNegativeInt(raw.targetMessageSeq) ? { targetMessageSeq: raw.targetMessageSeq } : {}),
    phase: raw.phase,
    ...(raw.renderer === 'native-light' || raw.renderer === 'official-shadow'
      ? { renderer: raw.renderer }
      : {}),
    ...(typeof raw.hint === 'string' && HINT_SET.has(raw.hint) ? { hint: raw.hint as LensHintType } : {}),
    ...(typeof raw.reason === 'string' ? { reason: raw.reason } : {}),
  }
}

export function validateLensSurfaceEvent(raw: unknown): LensSurfaceEvent | null {
  if (!isRecord(raw)) return null
  if (!isNonNegativeInt(raw.turn) || !isNonNegativeInt(raw.step)) return null
  if (typeof raw.surfaceId !== 'string' || !raw.surfaceId) return null
  if (!Array.isArray(raw.messages) || typeof raw.final !== 'boolean') return null
  const snapshot = raw.snapshot
  const surface = isRecord(snapshot) && snapshot.version === '1.0' ? snapshot.createSurface : null
  const official = isRecord(surface) && surface.surfaceId === raw.surfaceId &&
    surface.catalogId === BASIC_CATALOG_ID && Array.isArray(surface.components) &&
    surface.components.every(isRecord) && isRecord(surface.dataModel)
    ? {
        version: '1.0' as const,
        createSurface: {
          surfaceId: raw.surfaceId, catalogId: BASIC_CATALOG_ID,
          components: surface.components, dataModel: surface.dataModel,
        },
      }
    : undefined
  const messages = raw.messages
    .map(validateA2UIMessage)
    .filter((m): m is A2UIMessage => m !== null)
  return {
    turn: raw.turn,
    step: raw.step,
    ...(isNonNegativeInt(raw.targetMessageSeq) ? { targetMessageSeq: raw.targetMessageSeq } : {}),
    surfaceId: raw.surfaceId,
    messages,
    final: raw.final,
    ...(official ? { snapshot: official } : {}),
    ...(Array.isArray(raw.selectionPaths) ? { selectionPaths: raw.selectionPaths.filter(p => typeof p === 'string') } : {}),
  }
}

export function validateLensDisplayOverrideEvent(raw: unknown): LensDisplayOverrideEvent | null {
  if (!isRecord(raw)) return null
  if (!isNonNegativeInt(raw.turn) || !isNonNegativeInt(raw.step)) return null
  if (raw.mode !== 'collapse' && raw.mode !== 'passthrough') return null
  if (typeof raw.leadText !== 'string' || !isNonNegativeInt(raw.originalCharCount)) return null
  return {
    turn: raw.turn,
    step: raw.step,
    ...(isNonNegativeInt(raw.targetMessageSeq) ? { targetMessageSeq: raw.targetMessageSeq } : {}),
    mode: raw.mode,
    leadText: raw.leadText,
    originalCharCount: raw.originalCharCount,
  }
}

/** Resolve RFC 6901 JSON Pointer against an object */
export function getByJsonPointer(root: unknown, pointer: string): unknown {
  if (!pointer || pointer === '/') return root
  const tokens = pointer
    .replace(/^\//, '')
    .split('/')
    .map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~'))
  let cur: unknown = root
  for (const token of tokens) {
    if (Array.isArray(cur)) {
      const idx = Number(token)
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) return undefined
      cur = cur[idx]
    } else if (isRecord(cur)) {
      cur = cur[token]
    } else {
      return undefined
    }
  }
  return cur
}

/** Mutate a cloned branch at an RFC 6901 JSON Pointer */
export function setByJsonPointer(root: Record<string, unknown>, pointer: string, value: unknown): Record<string, unknown> {
  if (!pointer || pointer === '/') {
    return isRecord(value) ? { ...value } : { value }
  }
  const tokens = pointer
    .replace(/^\//, '')
    .split('/')
    .map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~'))

  const nextRoot: Record<string, unknown> = { ...root }
  let cur: Record<string, unknown> | unknown[] = nextRoot

  for (let i = 0; i < tokens.length - 1; i++) {
    const key = tokens[i]
    const nextKey = tokens[i + 1]
    const isNextIndex = /^\d+$/.test(nextKey)
    if (Array.isArray(cur)) {
      const idx = Number(key)
      const existing = cur[idx]
      const cloned = Array.isArray(existing)
        ? [...existing]
        : isRecord(existing)
          ? { ...existing }
          : isNextIndex
            ? []
            : {}
      cur[idx] = cloned
      cur = cloned as Record<string, unknown> | unknown[]
    } else {
      const existing = cur[key]
      const cloned = Array.isArray(existing)
        ? [...existing]
        : isRecord(existing)
          ? { ...existing }
          : isNextIndex
            ? []
            : {}
      cur[key] = cloned
      cur = cloned as Record<string, unknown> | unknown[]
    }
  }

  const last = tokens[tokens.length - 1]
  if (Array.isArray(cur)) {
    cur[Number(last)] = value
  } else {
    cur[last] = value
  }
  return nextRoot
}
