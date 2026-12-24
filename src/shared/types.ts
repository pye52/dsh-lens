export const BASIC_CATALOG_ID = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json'
export const DATA_CATALOG_ID = 'https://github.com/pye52/dsh-lens/catalogs/data/v1'
export const MVP_CATALOG_ID = 'https://github.com/pye52/dsh-lens/catalogs/mvp/v1'

export const LENS_EVENT_TYPES = {
  status: 'plugin:dsh-lens/status',
  surface: 'plugin:dsh-lens/surface',
  displayOverride: 'plugin:dsh-lens/display-override',
} as const

export type LensEventType = (typeof LENS_EVENT_TYPES)[keyof typeof LENS_EVENT_TYPES]

export const A2UI_BASIC_COMPONENT_NAMES = [
  'Column',
  'Row',
  'List',
  'Card',
  'Tabs',
  'Modal',
  'Divider',
  'Text',
  'Icon',
  'Image',
  'Video',
  'AudioPlayer',
  'Button',
  'TextField',
  'CheckBox',
  'ChoicePicker',
  'Slider',
  'DateTimeInput',
] as const

export const DATA_COMPONENT_NAMES = [
  'Stat',
  'Badge',
  'Table',
  'Chart',
  'ImageGallery',
  'File',
  'Callout',
  'Progress',
  'Steps',
  'KeyValue',
  'Quiz',
] as const

export const LEGACY_COMPONENT_NAMES = [
  'Stack',
  'Select',
  'CheckList',
] as const

export const ALL_COMPONENT_NAMES = [
  ...A2UI_BASIC_COMPONENT_NAMES,
  ...DATA_COMPONENT_NAMES,
  ...LEGACY_COMPONENT_NAMES,
] as const

export const MVP_COMPONENT_NAMES = [
  ...A2UI_BASIC_COMPONENT_NAMES,
  ...DATA_COMPONENT_NAMES,
] as const

export type A2UIBasicComponentName = (typeof A2UI_BASIC_COMPONENT_NAMES)[number]
export type DataComponentName = (typeof DATA_COMPONENT_NAMES)[number]
export type LegacyComponentName = (typeof LEGACY_COMPONENT_NAMES)[number]
export type MvpComponentName = (typeof ALL_COMPONENT_NAMES)[number]

export type LensHintType = 'table' | 'chart' | 'form' | 'cards' | 'checklist' | 'auto'

export type LensRenderer = 'official-shadow' | 'native-light'

export type LensPromptMode = 'full' | 'minimal' | 'strict' | 'off'

export type LensSkillMode = 'full' | 'compact'

export const LENS_THEME_PRESET_NAMES = ['oxide', 'blue', 'neutral'] as const

export type LensThemePresetName = (typeof LENS_THEME_PRESET_NAMES)[number]

export interface LensConfig {
  renderer: LensRenderer
  enabled: boolean
  /** Circuit breaker timeout in ms (default: 120000) */
  fallbackTimeoutMs: number
  /** Max characters buffered while probing for <!--ui:...--> header */
  probeMaxChars: number
  /** Replies shorter than this use passthrough mode instead of collapsing prose */
  passthroughMaxChars: number
  /** Optional provider route override for the UI sidecar (inherits session provider when omitted) */
  sidecarProvider?: string
  /** Optional lightweight model override for the UI sidecar (supports "model" or "provider/model") */
  sidecarModel?: string
  /** Main agent prompt delivery tier */
  promptMode?: LensPromptMode
  /** Sidecar skill documentation tier */
  skillMode?: LensSkillMode
  /** Optional custom instruction appended to the main agent prompt (capped at 1200 chars) */
  customPrompt?: string
  /** Allow one diagnostic self-repair retry on recoverable sidecar schema failures */
  sidecarRepair?: boolean
  /** Built-in theme preset name (default: 'oxide') */
  theme?: LensThemePresetName
  /** Optional hex accent color override (e.g. '#10b981') */
  accentColor?: string
}

export const DEFAULT_LENS_CONFIG: LensConfig = {
  renderer: 'official-shadow',
  enabled: true,
  fallbackTimeoutMs: 120_000,
  probeMaxChars: 24,
  passthroughMaxChars: 120,
  promptMode: 'full',
  skillMode: 'full',
  customPrompt: '',
  sidecarRepair: true,
  theme: 'oxide',
  accentColor: '',
}

export interface A2UIBinding {
  '@path': string
}

export interface A2UICallExpression {
  '@call': string
  args: Record<string, unknown>
}

export interface A2UICheck {
  condition: A2UIBinding | A2UICallExpression
  message?: string
}

export type A2UIActionContextValue = string | number | boolean | A2UIBinding

export interface A2UILegacyActionSpec {
  event: string
  label?: string
  context?: Record<string, A2UIActionContextValue>
}

export interface A2UINativeActionSpec {
  event: {
    name: string
    context?: Record<string, A2UIActionContextValue>
  }
  label?: string
}

export type A2UIActionSpec = A2UILegacyActionSpec | A2UINativeActionSpec

export interface TemplateChildList {
  componentId: string
  path: string
}

export interface A2UIComponentNode {
  id: string
  component: MvpComponentName
  '@catalogId'?: string
  '@checks'?: A2UICheck[]
  '@when'?: unknown
  when?: unknown
  lockMode?: 'once' | 'editable'
  child?: string
  children?: string[] | TemplateChildList
  tabs?: Array<{ title: unknown; child: string }>
  trigger?: string
  content?: string
  props?: Record<string, unknown>
  action?: A2UIActionSpec
  [key: string]: unknown
}

export interface CreateSurfaceMessage {
  version?: '1.0'
  createSurface: {
    surfaceId: string
    catalogId: string
    root?: string
    components?: A2UIComponentNode[]
    dataModel?: Record<string, unknown>
  }
}

export interface UpdateComponentsMessage {
  version?: '1.0'
  updateComponents: {
    surfaceId: string
    components: A2UIComponentNode[]
  }
}

export interface UpdateDataModelMessage {
  version?: '1.0'
  updateDataModel: {
    surfaceId: string
    path?: string
    value: unknown
  }
}

export interface DeleteSurfaceMessage {
  version?: '1.0'
  deleteSurface: {
    surfaceId: string
  }
}

export type A2UIMessage =
  | CreateSurfaceMessage
  | UpdateComponentsMessage
  | UpdateDataModelMessage
  | DeleteSurfaceMessage

export interface SidecarMetaFrame {
  type: 'meta'
  shouldRender: boolean
  mode?: 'collapse' | 'passthrough'
  leadText?: string
}

export interface LensStatusEvent {
  turn: number
  step: number
  targetMessageSeq?: number
  renderer?: LensRenderer
  theme?: LensThemePresetName
  accentColor?: string
  phase: 'streaming' | 'settled' | 'fallback'
  hint?: LensHintType
  reason?: string
}

/** A complete surface that can be rendered without replaying Lens deltas. */
export interface OfficialSnapshot {
  version: '1.0'
  createSurface: {
    surfaceId: string
    catalogId: string
    components: Record<string, unknown>[]
    dataModel: Record<string, unknown>
  }
}

export interface LensSurfaceEvent {
  snapshot?: OfficialSnapshot
  selectionPaths?: string[]
  turn: number
  step: number
  targetMessageSeq?: number
  surfaceId: string
  messages: A2UIMessage[]
  final: boolean
}

export interface LensDisplayOverrideEvent {
  turn: number
  step: number
  targetMessageSeq?: number
  mode: 'collapse' | 'passthrough'
  leadText: string
  originalCharCount: number
}

export interface A2UIActionPayload {
  surfaceId: string
  action: string
  sourceComponentId: string
  timestamp: string
  summary: string
  context: Record<string, unknown>
}
