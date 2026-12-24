import { isValidUax31Identifier } from '@a2ui/web_core/v1_0'
import { parseChecks } from './checks.js'
import {
  ALL_COMPONENT_NAMES,
  BASIC_CATALOG_ID,
  DATA_CATALOG_ID,
  LENS_THEME_PRESET_NAMES,
  MVP_CATALOG_ID,
  type A2UIActionContextValue,
  type A2UIActionSpec,
  type A2UIBinding,
  type A2UIComponentNode,
  type A2UIMessage,
  type LensDisplayOverrideEvent,
  type LensHintType,
  type LensStatusEvent,
  type LensSurfaceEvent,
  type LensThemePresetName,
  type MvpComponentName,
  type SidecarMetaFrame,
} from './types.js'

const CATALOGS = new Set([MVP_CATALOG_ID, BASIC_CATALOG_ID, DATA_CATALOG_ID])
const COMPONENT_SET = new Set<string>(ALL_COMPONENT_NAMES)
const HINT_SET = new Set<string>(['table', 'chart', 'form', 'cards', 'checklist', 'auto'])
const THEME_SET = new Set<string>(LENS_THEME_PRESET_NAMES)
const HEX_COLOR_RE = /^(?:#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8})$/
const HINT_REGEX = /^\s*<!--\s*ui:(table|chart|form|cards|checklist|auto)\s*-->\s*/i
const MAX_COMPONENTS_PER_BATCH = 128
const MAX_TABLE_ROWS = 50
const MAX_TABLE_COLUMNS = 12
const MAX_CHART_SERIES = 6
const MAX_CHART_POINTS = 120

const TONE_ALIASES: Record<string, string> = {
  neutral: 'neutral',
  info: 'info',
  note: 'info',
  success: 'success',
  positive: 'success',
  good: 'success',
  warn: 'warn',
  warning: 'warn',
  caution: 'warn',
  danger: 'danger',
  error: 'danger',
  negative: 'danger',
  bad: 'danger',
  muted: 'muted',
  secondary: 'muted',
}

const CHART_KIND_ALIASES: Record<string, string> = {
  bar: 'bar',
  column: 'bar',
  columns: 'bar',
  hbar: 'hbar',
  barh: 'hbar',
  horizontal: 'hbar',
  horizontalBar: 'hbar',
  line: 'line',
  spline: 'line',
  area: 'area',
  pie: 'pie',
  donut: 'donut',
  doughnut: 'donut',
  ring: 'donut',
}

export function normalizeTone(tone: unknown): string | undefined {
  if (typeof tone !== 'string') return undefined
  return TONE_ALIASES[tone] ?? TONE_ALIASES[tone.toLowerCase()]
}

export function normalizeChartKind(kind: unknown): string | undefined {
  if (typeof kind !== 'string') return undefined
  return CHART_KIND_ALIASES[kind] ?? CHART_KIND_ALIASES[kind.toLowerCase()]
}

export function parseUiHintPrefix(text: string): { hint: LensHintType; rest: string } | null {
  const match = HINT_REGEX.exec(text)
  if (!match) return null
  return {
    hint: match[1].toLowerCase() as LensHintType,
    rest: text.slice(match[0].length),
  }
}

export function findUiHint(text: string): { hint: LensHintType; start: number; end: number } | null {
  if (!text.includes('<!--')) return null
  const prefix = parseUiHintPrefix(text)
  if (prefix) return { hint: prefix.hint, start: 0, end: text.length - prefix.rest.length }

  let fence = ''
  for (const line of text.matchAll(/[^\n]+/g)) {
    const value = line[0].trim()
    if (fence) {
      if (value.startsWith(fence) && /^(?:`+|~+)$/.test(value)) fence = ''
      continue
    }
    fence = /^(?:`{3,}|~{3,})/.exec(value)?.[0] ?? ''
    if (fence) continue

    const marker = parseUiHintPrefix(value)
    if (marker && !marker.rest) {
      const end = Math.min(text.length, line.index + line[0].length + 1)
      return { hint: marker.hint, start: line.index, end }
    }
  }
  return null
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
  if (node.component === 'File') {
    const source = isRecord(node.props) ? node.props : node
    return [source as FileReference]
  }
  const items = isRecord(node.props) && Array.isArray(node.props.items)
    ? node.props.items
    : Array.isArray(node.items)
      ? node.items
      : []
  return items as FileReference[]
}

function isValidActionContext(ctx: unknown): ctx is Record<string, A2UIActionContextValue> {
  if (!isRecord(ctx)) return false
  for (const value of Object.values(ctx)) {
    if (isBinding(value)) continue
    if (!['string', 'number', 'boolean'].includes(typeof value)) return false
  }
  return true
}

function parseAction(rawAction: unknown): A2UIActionSpec | 'invalid' | undefined {
  if (!isRecord(rawAction)) return undefined
  if (typeof rawAction.event === 'string' && rawAction.event.length > 0) {
    if (rawAction.context !== undefined && !isValidActionContext(rawAction.context)) return 'invalid'
    return {
      event: rawAction.event,
      ...(typeof rawAction.label === 'string' ? { label: rawAction.label } : {}),
      ...(isRecord(rawAction.context) ? { context: rawAction.context as Record<string, A2UIActionContextValue> } : {}),
    }
  }
  if (isRecord(rawAction.event) && typeof rawAction.event.name === 'string' && rawAction.event.name.length > 0) {
    if (rawAction.event.context !== undefined && !isValidActionContext(rawAction.event.context)) return 'invalid'
    return {
      event: {
        name: rawAction.event.name,
        ...(isRecord(rawAction.event.context)
          ? { context: rawAction.event.context as Record<string, A2UIActionContextValue> }
          : {}),
      },
      ...(typeof rawAction.label === 'string' ? { label: rawAction.label } : {}),
    }
  }
  if (isRecord(rawAction.context) && !isValidActionContext(rawAction.context)) return 'invalid'
  return undefined
}

export function extractActionEvent(action: A2UIActionSpec | undefined): {
  name: string
  context: Record<string, A2UIActionContextValue>
} | null {
  if (!action) return null
  if (typeof action.event === 'string') {
    const legacy = action as { event: string; context?: Record<string, A2UIActionContextValue> }
    return { name: legacy.event, context: legacy.context ?? {} }
  }
  return { name: action.event.name, context: action.event.context ?? {} }
}

const RESERVED_NODE_KEYS = new Set([
  'id',
  'component',
  '@catalogId',
  '@checks',
  'children',
  'props',
  'action',
])

function readProp(raw: Record<string, unknown>, key: string): unknown {
  if (key in raw) return raw[key]
  if (isRecord(raw.props) && key in raw.props) return raw.props[key]
  return undefined
}

function isComponentId(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 128) return false
  return isValidUax31Identifier(value)
}

export function validateComponentNode(raw: unknown): A2UIComponentNode | null {
  if (!isRecord(raw)) return null
  if (!isComponentId(raw.id)) return null
  if (typeof raw.component !== 'string' || !COMPONENT_SET.has(raw.component)) return null

  const component = raw.component as MvpComponentName

  // Privacy redline: never permit obscured password inputs.
  if (component === 'TextField' && readProp(raw, 'variant') === 'obscured') return null

  const node: A2UIComponentNode = {
    id: raw.id,
    component,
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
    node.children = raw.children.filter(isComponentId)
  } else if (
    isRecord(raw.children) &&
    isComponentId(raw.children.componentId) &&
    typeof raw.children.path === 'string' &&
    raw.children.path.startsWith('/')
  ) {
    node.children = { componentId: raw.children.componentId, path: raw.children.path }
  }

  if (isRecord(raw.props)) {
    node.props = { ...raw.props }
  }

  // Copy native A2UI v1.0 flat properties directly onto node without polluting legacy nodes.
  for (const [key, value] of Object.entries(raw)) {
    if (RESERVED_NODE_KEYS.has(key) || value === undefined) continue
    node[key] = value
  }

  // Safe alias normalization for tone & chart kind.
  const normalizeInPlace = (target: Record<string, unknown>) => {
    if ('tone' in target) {
      const normalized = normalizeTone(target.tone)
      if (normalized) target.tone = normalized
    }
    if (component === 'Chart' && 'kind' in target) {
      const normalized = normalizeChartKind(target.kind)
      if (normalized) target.kind = normalized
    }
  }
  normalizeInPlace(node)
  if (isRecord(node.props)) normalizeInPlace(node.props)

  // File & ImageGallery strict validation
  if (component === 'File') {
    const candidate = isRecord(node.props) && 'path' in node.props ? node.props : node
    if (!isFileReference(candidate)) return null
  }
  if (component === 'ImageGallery') {
    const items = readProp(node, 'items')
    if (!Array.isArray(items) || !items.length) return null
    if (!items.every(isFileReference)) return null
    if (!items.every(item => isImagePath(item.path))) return null
  }

  // Data extension component validation & bounded truncation
  if (component === 'Table') {
    const columns = readProp(node, 'columns')
    const rows = readProp(node, 'rows')
    if (Array.isArray(columns) && columns.length > MAX_TABLE_COLUMNS) {
      const trimmed = columns.slice(0, MAX_TABLE_COLUMNS)
      if (isRecord(node.props) && 'columns' in node.props) node.props.columns = trimmed
      else node.columns = trimmed
    }
    if (Array.isArray(rows) && rows.length > MAX_TABLE_ROWS) {
      const trimmed = rows.slice(0, MAX_TABLE_ROWS)
      if (isRecord(node.props) && 'rows' in node.props) node.props.rows = trimmed
      else node.rows = trimmed
    }
  }

  if (component === 'Chart') {
    const series = readProp(node, 'series')
    if (Array.isArray(series) && series.length > MAX_CHART_SERIES) {
      const trimmed = series.slice(0, MAX_CHART_SERIES)
      if (isRecord(node.props) && 'series' in node.props) node.props.series = trimmed
      else node.series = trimmed
    }
    const data = readProp(node, 'data')
    if (Array.isArray(data) && data.length > MAX_CHART_POINTS) {
      const trimmed = data.slice(0, MAX_CHART_POINTS)
      if (isRecord(node.props) && 'data' in node.props) node.props.data = trimmed
      else node.data = trimmed
    }
  }

  if (component === 'Callout') {
    const content = readProp(node, 'content') ?? readProp(node, 'text')
    if (content === undefined || content === null) return null
  }

  if (component === 'Progress') {
    const value = readProp(node, 'value')
    if (typeof value !== 'number' && !isBinding(value) && !isRecord(value)) return null
  }

  if (component === 'Steps') {
    const items = readProp(node, 'items')
    if (!Array.isArray(items) || !items.length) return null
  }

  if (component === 'KeyValue') {
    const items = readProp(node, 'items') ?? readProp(node, 'pairs')
    if (!Array.isArray(items) && !isRecord(items)) return null
  }

  if (component === 'Quiz') {
    const question = readProp(node, 'question')
    const options = readProp(node, 'options')
    const answer = readProp(node, 'answer')
    if (typeof question !== 'string' || !question.trim()) return null
    if (!Array.isArray(options) || options.length < 2) return null
    if (answer === undefined) return null
  }

  if (raw.action !== undefined) {
    const parsedAction = parseAction(raw.action)
    if (parsedAction === 'invalid') return null
    if (parsedAction) node.action = parsedAction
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

export interface ComponentParseDiagnostics {
  components: A2UIComponentNode[]
  dropped: Array<{ index: number; id?: string; component?: string; reason: string }>
  fatal: boolean
}

export function parseComponentsWithDiagnostics(items: unknown[]): ComponentParseDiagnostics {
  if (items.length > MAX_COMPONENTS_PER_BATCH) {
    return {
      components: [],
      dropped: [{ index: 0, reason: `too_many_components:${items.length}>${MAX_COMPONENTS_PER_BATCH}` }],
      fatal: true,
    }
  }
  const components: A2UIComponentNode[] = []
  const dropped: ComponentParseDiagnostics['dropped'] = []
  let fatal = false
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    const node = validateComponentNode(item)
    if (node) {
      components.push(node)
      continue
    }
    if (isRecord(item)) {
      const id = typeof item.id === 'string' ? item.id : undefined
      const comp = typeof item.component === 'string' ? item.component : undefined
      if ('@checks' in item) {
        dropped.push({ index: i, id, component: comp, reason: 'invalid_checks' })
        fatal = true
      } else if (comp === 'ImageGallery' || comp === 'File') {
        dropped.push({ index: i, id, component: comp, reason: 'invalid_file_reference' })
        fatal = true
      } else if (comp === 'TextField' && readProp(item, 'variant') === 'obscured') {
        dropped.push({ index: i, id, component: comp, reason: 'forbidden_obscured_input' })
        fatal = true
      } else if (!isComponentId(item.id)) {
        dropped.push({ index: i, id, component: comp, reason: 'invalid_component_id' })
      } else {
        dropped.push({ index: i, id, component: comp, reason: 'unsupported_or_invalid_component' })
      }
    } else {
      dropped.push({ index: i, reason: 'non_object_component' })
    }
  }
  return { components, dropped, fatal }
}

function parseComponents(items: unknown[]): A2UIComponentNode[] | null {
  const result = parseComponentsWithDiagnostics(items)
  if (result.fatal) return null
  return result.components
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
    ...(typeof raw.theme === 'string' && THEME_SET.has(raw.theme)
      ? { theme: raw.theme as LensThemePresetName }
      : {}),
    ...(typeof raw.accentColor === 'string' && HEX_COLOR_RE.test(raw.accentColor)
      ? { accentColor: raw.accentColor }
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
