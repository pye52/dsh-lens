import React, { memo, useMemo, useState, useSyncExternalStore } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {
  ConversationLocation,
  ConversationNodeDefinition,
  MessageImagesOwnerProps,
} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ChatNodeViewProps, ReasoningBodyOwnerProps, TurnTailOwnerProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots/client'
import { SurfaceStore, type SurfaceState } from '../shared/reducer.js'
import { findUiHint, isPotentialUiHintPrefix } from '../shared/schema.js'
import { LENS_EVENT_TYPES, type LensThemePresetName } from '../shared/types.js'
import { lensSurfaceDefinition, lensTurnDefinition, type LensNodeData } from './records.js'
import { useMarkdownDelegate, type MarkdownFileMentions } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { AttachmentContext, workspaceAttachment } from './attachments.js'
import { displayBlocks, galleryImages } from './blocks.js'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { buildThemeVariables, cssVar } from './theme.js'
import { typography } from './typography.js'
import {
  createLensLocaleBridge,
  LENS_DICTIONARIES,
  LENS_LOCALE_NS,
  LensLocaleProvider,
  useLensT,
  type HostLocaleService,
  type LensLocaleBridge,
} from './locale.js'
import { formatActionUserMessage, LensActionCapsule, LensErrorBoundary, LensSurface } from './surface.js'

export type { LensNodeData, LensTurnData } from './records.js'

export interface LensActionChatData {
  readonly rawText: string
  readonly seq: number
  readonly time: number
}

declare module '@deepseek-ai/dsh-client-ui-chat/client' {
  interface ChatNodeDataMap {
    /** Compact capsule for [A2UI Action] user messages. */
    'lens-action': LensActionChatData
    'lens-turn': LensNodeData
  }
}

const ACTION_PREFIX = '[A2UI Action]'

function extractUserText(content: readonly unknown[]): string {
  const parts: string[] = []
  for (const block of content) {
    const b = block as { type?: string; text?: string }
    if (b.type === 'text' && typeof b.text === 'string') {
      parts.push(b.text)
    }
  }
  return parts.join('')
}

const lensActionDefinition: ConversationNodeDefinition<LensActionChatData> = {
  kind: 'lens-action',
  target: 'chat',
  match(event) {
    if (event.type !== 'user/message' || event.surfaceOp !== 'append') return null
    if (event.data.source.kind !== 'user') return null
    const rawText = extractUserText(event.data.content)
    if (!rawText.startsWith(ACTION_PREFIX)) return null
    return { id: String(event.data.id), role: 'start', exclusive: true }
  },
  start(_context, match) {
    if (match.event.type !== 'user/message') {
      throw new Error('dsh-lens: lens-action start requires user/message')
    }
    return {
      rawText: extractUserText(match.event.data.content),
      seq: match.event.seq,
      time: match.event.time,
    }
  },
  update(context) {
    return context.state
  },
  buildViewNode(context) {
    if (!context.state) return null
    const location: ConversationLocation =
      context.start?.location ?? context.matches[0]?.location ?? { kind: 'unresolved' }
    const opensExchange = location.kind === 'step' && location.step.step === 1
    return {
      key: context.key,
      kind: 'lens-action',
      id: context.id,
      target: 'chat',
      anchorSeq: context.state.seq,
      location,
      visibility: 'visible',
      groupTree: opensExchange ? 'exchange' : 'input',
      data: context.state,
    }
  },
}

const LensActionNodeView = memo(function LensActionNodeView({
  node,
}: Pick<ChatNodeViewProps<'lens-action'>, 'node'>) {
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '4px 0' }}>
      <LensActionCapsule rawText={node.data.rawText} />
    </div>
  )
})

function LensNoticeView({
  node, localeBridge,
}: Pick<ChatNodeViewProps<'lens-turn'>, 'node'> & InjectFace<{ localeBridge: LensLocaleBridge }>) {
  const { t } = useSyncExternalStore(localeBridge.subscribe, localeBridge.getSnapshot, localeBridge.getSnapshot)
  const { reason } = node.data
  if (reason === 'invalid_instructions') return <div role="alert">{t('instructions.invalid')}</div>
  if (reason === 'no_surface') return <div role="alert">{t('instructions.missing')}</div>
  return <div role="alert">{t('instructions.failed')}</div>
}

type AssistantProps = ChatNodeViewProps<'assistant-step'>

interface NativeProps extends AssistantProps {
  renderSlot: {
    (key: 'conversation.chat.message.images', props: MessageImagesOwnerProps): React.ReactNode
    (key: 'conversation.chat.reasoning.body', props: ReasoningBodyOwnerProps): React.ReactNode
  }
}

interface LensAssistantInjected {
  Native: React.ComponentType<NativeProps>
  nativeProps: Record<string, unknown>
  fileMentions: (owner: TurnTailOwnerProps) => MarkdownFileMentions | undefined
  onFollowup: (text: string) => Promise<boolean>
  localeBridge: LensLocaleBridge
}

type LensAssistantNodeProps = AssistantProps & InjectFace<LensAssistantInjected>

const emptySource = {
  subscribe: () => () => {},
  getSnapshot: () => undefined,
}

export interface LensCardSectionProps {
  lens: LensNodeData
  surface?: Readonly<SurfaceState>
  originalText: string
  mainStreaming?: boolean
  onFollowup: LensAssistantInjected['onFollowup']
  renderOriginal: (hideText: boolean, hideGalleryImages?: boolean) => React.ReactNode
}

export function LensCardSection({
  lens, surface, originalText, mainStreaming, onFollowup, renderOriginal,
}: LensCardSectionProps) {
  const t = useLensT()
  const [showOriginal, setShowOriginal] = useState(false)
  const store = useMemo(() => new SurfaceStore(surface), [surface])
  const themeVars = useMemo(
    () => buildThemeVariables(lens.theme, lens.accentColor) as React.CSSProperties,
    [lens.theme, lens.accentColor],
  )
  const waiting = lens.phase === 'streaming'
  const collapsed = !waiting && lens.override?.mode === 'collapse'
  const count = lens.override?.originalCharCount ?? originalText.length
  const hideText = waiting
    ? !mainStreaming && findUiHint(originalText) !== null
    : collapsed && !showOriginal
  return (
    <LensErrorBoundary fallback={renderOriginal(false)}>
      {renderOriginal(hideText, !waiting && !showOriginal)}
      <div className="dsh-lens-node" style={{ display: 'grid', gap: 8, margin: '6px 0', ...themeVars }}>
        {!waiting && lens.override && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              ...typography.body,
              color: cssVar.text,
            }}
          >
            <span>{lens.override?.leadText}</span>
            {collapsed && originalText && (
              <button
                className="lens-pill-btn"
                type="button"
                onClick={() => setShowOriginal(value => !value)}
                style={{
                  border: `1px solid ${cssVar.border}`,
                  borderRadius: 999,
                  padding: '3px 10px',
                  background: cssVar.well,
                  whiteSpace: 'nowrap',
                  fontSize: 12.5,
                  lineHeight: 1.4,
                  color: cssVar.muted,
                  cursor: 'pointer',
                }}
              >
                {showOriginal ? t('card.hideOriginal') : t('card.showOriginal', { count })}
              </button>
            )}
          </div>
        )}
        <LensSurface
          store={store}
          renderer={lens.renderer}
          hint={lens.hint}
          theme={lens.theme}
          accentColor={lens.accentColor}
          mainStreaming={mainStreaming}
          onAction={payload => onFollowup(formatActionUserMessage(payload))}
        />
      </div>
    </LensErrorBoundary>
  )
}

const LensAssistantNodeView = memo(function LensAssistantNodeView({
  Native, nativeProps, fileMentions, onFollowup, localeBridge, ...props
}: LensAssistantNodeProps) {
  const { node, groupPart, useTurnData, renderFactorySlot } = props
  const { data, location } = node
  const { fileImages } = useMarkdownDelegate()
  const tail = useTurnData('turn-tail')
  const lens = useTurnData('lens-turn')?.[data.step]
  const source = location.kind === 'step' ? location.step.data.source('lens-surface') : emptySource
  const surface = useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)
  const localeSnap = useSyncExternalStore(localeBridge.subscribe, localeBridge.getSnapshot, localeBridge.getSnapshot)

  // The original message owns the slots. Use the host content factories for images and reasoning.
  const renderSlot: NativeProps['renderSlot'] = (_, input) =>
    'images' in input
      ? renderFactorySlot('conversation.images.content', input)
      : renderFactorySlot('conversation.chat.reasoning.content', input)

  const images = useMemo(() => galleryImages(data.blocks, surface), [data.blocks, surface])
  const renderOriginal = (hideText: boolean, hideGalleryImages = false) => {
    const blocks = displayBlocks(data.blocks, hideText, hideGalleryImages ? images : undefined)
    const original = blocks === data.blocks ? node : { ...node, data: { ...data, blocks } }
    return <Native {...props} {...nativeProps} node={original} renderSlot={renderSlot} />
  }

  if (groupPart === 'reasoning') return renderOriginal(false)
  const raw = data.blocks.filter(block => block.kind === 'text').map(block => block.text).join('')
  if (!lens) {
    const probing = data.status === 'running' && raw.length > 0 && isPotentialUiHintPrefix(raw)
    return renderOriginal(probing)
  }
  if (data.status === 'interrupted') return renderOriginal(false)
  if (lens.targetMessageSeq !== undefined && lens.targetMessageSeq !== data.finalNode?.seq) {
    return renderOriginal(false)
  }
  if (lens.phase === 'fallback') {
    if (lens.targetMessageSeq === undefined) return renderOriginal(false)
    if (lens.reason === 'sidecar_declined_render' || lens.reason === 'superseded') return renderOriginal(false)
    const timeout = lens.reason?.startsWith('sidecar_timeout_')
    return (
      <>
        {renderOriginal(false)}
        <div role="status" style={{ fontSize: 13, color: cssVar.muted }}>
          {localeSnap.t(timeout ? 'surface.timeout' : 'surface.failed')}
        </div>
      </>
    )
  }
  // A patch updates the original card. Keep this reply visible without duplicating the card.
  if (lens.phase === 'settled' && !surface?.final) return renderOriginal(false)

  const turn = location.kind === 'step' || location.kind === 'turn' ? location.turn : undefined
  const seq = data.finalNode?.seq
  const mentions = turn?.status === 'closed' && seq !== undefined && tail?.closing?.finalNode.seq === seq
    ? fileMentions({ turn, seq, openFile: props.openFile })
    : undefined

  const resolveAttachment = (path: string) => {
    const block = images.get(path)
    if (block) {
      const image = renderFactorySlot('conversation.images.content', {
        images: [{ attachment: block.attachment }], loadImage: props.loadImage, align: 'start',
      })
      if (image) return { image }
    }
    return workspaceAttachment(path, raw, mentions, fileImages?.resolve, props.openFile)
  }

  return (
    <LensLocaleProvider t={localeSnap.t}>
      <AttachmentContext.Provider value={resolveAttachment}>
        <LensCardSection
          lens={lens}
          surface={surface}
          originalText={raw}
          mainStreaming={data.status === 'running'}
          renderOriginal={renderOriginal}
          onFollowup={onFollowup}
        />
      </AttachmentContext.Provider>
    </LensLocaleProvider>
  )
})

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotMap {
    'settings.general.group.display.item': { kind: 'list'; scope: 'root'; owner: {} }
  }
}

interface DisplayForms {
  get(id: string): DisplaySettings['hooks']['settings'] & {
    set(key: 'generationEnabled' | 'promptMode' | 'skillMode' | 'theme', value: boolean | string): Promise<boolean>
  }
  whileServed(ids: string[], register: () => () => void): () => void
}

interface DisplaySettings {
  hooks: {
    settings: {
      getSnapshot(): {
        status: string
        writable: boolean
        value?: {
          generationEnabled: boolean
          promptMode?: 'full' | 'minimal' | 'strict' | 'off'
          skillMode?: 'full' | 'compact'
          theme?: LensThemePresetName
        }
      }
      subscribe(listener: () => void): () => void
    }
  }
  save(enabled: boolean): Promise<boolean>
  saveOption?(key: 'promptMode' | 'skillMode' | 'theme', value: string): Promise<boolean>
  localeBridge: LensLocaleBridge
}

function DisplayPreference({ useSettings, save, saveOption, localeBridge }: InjectFace<DisplaySettings>) {
  const { t } = useSyncExternalStore(localeBridge.subscribe, localeBridge.getSnapshot, localeBridge.getSnapshot)
  const state = useSettings(value => value)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const disabled = saving || state.status !== 'ready' || !state.writable
  const change = async (enabled: boolean) => {
    setSaving(true)
    setFailed(false)
    const accepted = await save(enabled).catch(() => false)
    setFailed(!accepted)
    setSaving(false)
  }
  const changeOption = async (key: 'promptMode' | 'skillMode' | 'theme', value: string) => {
    if (!saveOption) return
    setSaving(true)
    setFailed(false)
    const accepted = await saveOption(key, value).catch(() => false)
    setFailed(!accepted)
    setSaving(false)
  }
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{ flex: 1 }}>
        <div>{t('settings.title')}</div>
        <small>{t('settings.description')}</small>
        {failed && <div role="alert">{t('settings.error')}</div>}
      </div>
      <Switch label={t('settings.title')} checked={state.value?.generationEnabled ?? true}
        disabled={disabled} onChange={change} />
    </div>
    {state.value?.promptMode !== undefined && (
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
        <span>{t('settings.promptMode')}</span>
        <select
          disabled={disabled}
          value={state.value.promptMode}
          onChange={e => changeOption('promptMode', e.target.value)}
        >
          <option value="full">{t('settings.mode.full')}</option>
          <option value="minimal">{t('settings.mode.minimal')}</option>
          <option value="strict">{t('settings.mode.strict')}</option>
          <option value="off">{t('settings.mode.off')}</option>
        </select>
      </label>
    )}
    {state.value?.skillMode !== undefined && (
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
        <span>{t('settings.skillMode')}</span>
        <select
          disabled={disabled}
          value={state.value.skillMode}
          onChange={e => changeOption('skillMode', e.target.value)}
        >
          <option value="full">{t('settings.skill.full')}</option>
          <option value="compact">{t('settings.skill.compact')}</option>
        </select>
      </label>
    )}
    {state.value?.theme !== undefined && (
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
        <span>{t('settings.theme')}</span>
        <select
          disabled={disabled}
          value={state.value.theme}
          onChange={e => changeOption('theme', e.target.value)}
        >
          <option value="oxide">{t('settings.theme.oxide')}</option>
          <option value="blue">{t('settings.theme.blue')}</option>
          <option value="neutral">{t('settings.theme.neutral')}</option>
        </select>
      </label>
    )}
  </div>
}

export const inject = ['uiConversation', 'slots', 'sessions'] as const

export function apply(ctx: Context): void {
  const localeBridge = createLensLocaleBridge()
  ;(ctx as Context & {
    inject: (deps: string[], cb: (scope: Context & { locale?: HostLocaleService }) => void) => void
  }).inject(['locale'], (scope) => {
    const hostLocale = scope.locale
    if (!hostLocale) return
    scope.effect(() => {
      const disposeDict = hostLocale.register(LENS_LOCALE_NS, LENS_DICTIONARIES)
      const bound = hostLocale.bind(LENS_LOCALE_NS)
      const sync = () => localeBridge.setTranslator((key, params) => bound(key, params))
      sync()
      const disposeSub = hostLocale.subscribe(sync)
      return () => {
        disposeSub()
        disposeDict()
        localeBridge.resetToFallback()
      }
    }, 'dsh-lens: dictionaries')
  })

  ctx.inject(['configForms'], scope => {
    const { configForms } = scope as Context & { configForms: DisplayForms }
    const settings = configForms.get('dsh-lens')
    const slot = 'settings.general.group.display.item'
    scope.effect(() => configForms.whileServed(['dsh-lens'], () =>
      scope.slots.inject(slot, () => scope.slots.register({
        name: slot, id: 'dsh-lens', order: 14,
        inject: () => ({
          hooks: { settings },
          save: (enabled: boolean) => settings.set('generationEnabled', enabled),
          saveOption: (key: 'promptMode' | 'skillMode' | 'theme', value: string) => settings.set(key, value),
          localeBridge,
        }),
      }, DisplayPreference)),
    ))
  })

  ctx.uiConversation.events.register({
    ...lensTurnDefinition,
    match: {
      [LENS_EVENT_TYPES.status]: lensTurnDefinition.match,
      [LENS_EVENT_TYPES.displayOverride]: lensTurnDefinition.match,
    },
  })
  ctx.uiConversation.events.register({
    ...lensSurfaceDefinition,
    match: { [LENS_EVENT_TYPES.surface]: lensSurfaceDefinition.match },
  })
  ctx.uiConversation.events.register({
    ...lensActionDefinition,
    match: { 'user/message': lensActionDefinition.match },
  })

  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register(
    { name: 'conversation.chat.node', key: 'lens-action' },
    LensActionNodeView,
  ))

  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register(
    { name: 'conversation.chat.node', key: 'lens-turn', inject: () => ({ localeBridge }) },
    LensNoticeView,
  ))

  // Follow the assistant slot lifecycle so the native renderer is available when the slot mounts.
  ctx.slots.inject('conversation.chat.message.images', () => {
    const native = ctx.slots.entries('conversation.chat.node').find(entry =>
      entry.options.key === 'assistant-step' && entry.children?.['conversation.chat.message.images'],
    )
    if (!native) return () => {}
    const injectNative = native.inject as ((id: string) => Record<string, unknown>) | undefined
    return ctx.slots.register({
      name: 'conversation.chat.node',
      key: 'assistant-step',
      priority: -10,
      locale: 'chat',
      inject: (sessionId: string): LensAssistantInjected => ({
        Native: native.component as React.ComponentType<NativeProps>,
        nativeProps: injectNative?.(sessionId) ?? {},
        fileMentions: owner => ctx.get('chatFileMentions')?.forClosing(owner, sessionId as SessionId),
        async onFollowup(text) {
          const binding = ctx.sessions.binding(sessionId as SessionId)
          if (!binding) return false
          const result = await binding.session.prompt([{ type: 'text', text }], 'queue')
          return result.ok
        },
        localeBridge,
      }),
    }, LensAssistantNodeView)
  })
}
