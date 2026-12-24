import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  A2uiSurface,
  createComponentImplementation,
  MarkdownComponentContext,
  useA2uiSurface,
  type ReactCatalogComponent,
} from '@a2ui/react'
import { Catalog, MessageProcessor, type DataModel, type SurfaceModel } from '@a2ui/web_core'
import { basicCatalog, injectBasicCatalogStyles } from '@a2ui/web_core/catalogs/basic/v1'
import { z } from 'zod'
import { DATA_CATALOG_ID, type A2UIComponentNode, type LensThemePresetName } from '../shared/types.js'
import { collectHiddenPaths, evaluateDynamicBoolean, LENS_CUSTOM_FUNCTIONS } from '../shared/functions.js'
import { typography } from './typography.js'
import { extractActionEvent, getByJsonPointer, isBinding, isRecord, setByJsonPointer } from '../shared/schema.js'
import { type FormSource } from './catalog.js'
import { buildOfficialMessage } from '../shared/official.js'
export { buildOfficialMessage } from '../shared/official.js'
import type { SurfaceState } from '../shared/reducer.js'
import { buildOfficialThemeCss, cssVar, isSignedDeltaString, splitNumberUnit, toneColors } from './theme.js'
import { RichMarkdownText } from './richtext.js'
import { getSurfaceDraft, updateSurfaceDraft } from './draft-store.js'
import { Sparkline } from './data-components.js'

export interface OfficialProps {
  state: SurfaceState
  renderExtension: (id: string, form?: FormSource) => React.ReactNode
  onSubmit: (node: A2UIComponentNode, context: Record<string, unknown>) => void
  fallback: React.ReactNode
  defaultButtonLabel?: string
  theme?: LensThemePresetName
  accentColor?: string
}

export function createLensBasicCatalog() {
  return basicCatalog.copyWith({
    functions: [
      ...[...basicCatalog.functions.values()].filter(fn => fn.name !== 'openUrl'),
      ...LENS_CUSTOM_FUNCTIONS,
    ],
  })
}

const lensBasic = createLensBasicCatalog()

export function officialFormSource(model: DataModel, selections: ReadonlySet<string>): FormSource {
  return {
    read() {
      let data = model.get<Record<string, unknown>>('/')
      // ChoicePicker stores a single selection in an array. Legacy Select bindings use the scalar value.
      for (const path of selections) {
        const selection = getByJsonPointer(data, path)
        if (Array.isArray(selection)) data = setByJsonPointer(data, path, selection[0])
      }
      return data
    },
    subscribe(listener) {
      return model.subscribe('/', listener).unsubscribe
    },
  }
}

const ReactiveStatView: React.FC<{
  label: unknown
  value: unknown
  delta: unknown
  spark?: number[]
  size?: string
  tone?: string
}> = ({ label, value, delta, spark, size, tone }) => {
  const isHero = size === 'hero'
  const displayVal = value === null || value === undefined ? '—' : value
  const parts = splitNumberUnit(typeof displayVal === 'number' ? displayVal : String(displayVal))
  const deltaStr = delta !== undefined && delta !== null ? String(delta) : undefined
  const signedDelta = isSignedDeltaString(deltaStr)
  const deltaColor =
    signedDelta === 'pos' ? cssVar.badgeSuccessText : signedDelta === 'neg' ? cssVar.badgeDangerText : cssVar.accent
  const numberColor = tone && tone !== 'neutral' ? toneColors(tone).text : cssVar.text
  const sparkColor =
    tone === 'success' || signedDelta === 'pos'
      ? cssVar.badgeSuccessText
      : tone === 'danger' || signedDelta === 'neg'
        ? cssVar.badgeDangerText
        : cssVar.accent

  return (
    <div
      data-lens-stat={isHero ? 'hero' : 'standard'}
      style={{
        background: cssVar.bg,
        border: `1px solid ${cssVar.border}`,
        borderRadius: 10,
        padding: isHero ? '14px 18px' : '12px 14px',
        minWidth: 0,
        overflowWrap: 'anywhere',
        flex: '1 1 140px',
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
      }}
    >
      <div style={{ fontSize: 12, color: cssVar.muted }}>{String(label ?? '')}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div
          style={{
            ...(isHero ? typography.hero : { fontSize: 22, fontWeight: 700, lineHeight: 1.2 }),
            color: numberColor,
            ...typography.tabular,
          }}
        >
          {parts.prefix && (
            <span style={{ fontSize: '0.68em', fontWeight: 500, color: cssVar.muted, marginRight: 1 }}>
              {parts.prefix}
            </span>
          )}
          <span>{parts.number}</span>
          {parts.suffix && (
            <span style={{ fontSize: '0.65em', fontWeight: 500, color: cssVar.muted, marginLeft: 1 }}>
              {parts.suffix}
            </span>
          )}
        </div>
        {Array.isArray(spark) && spark.length >= 2 && (
          <Sparkline values={spark} color={sparkColor} width={isHero ? 104 : 76} height={isHero ? 26 : 20} />
        )}
      </div>
      {deltaStr && (
        <div style={{ fontSize: 12, fontWeight: 500, color: deltaColor, ...typography.tabular }}>
          {deltaStr}
        </div>
      )}
    </div>
  )
}

function dataCatalog(
  render: OfficialProps['renderExtension'],
  selections: ReadonlySet<string>,
  getState: () => SurfaceState,
) {
  const simpleExtensions = [
    'Table',
    'Chart',
    'Badge',
    'StyledText',
    'ImageGallery',
    'File',
    'Callout',
    'Progress',
    'Steps',
    'KeyValue',
    'Quiz',
  ].map(name =>
    createComponentImplementation(
      { name, schema: z.object({ sourceId: z.string() }) },
      ({ props }) => <>{render(props.sourceId)}</>,
    ),
  )

  const statComponent = createComponentImplementation(
    {
      name: 'Stat',
      schema: z.object({
        sourceId: z.string(),
        label: z.any().optional(),
        value: z.any().optional(),
        delta: z.any().optional(),
        spark: z.array(z.number()).optional(),
        size: z.string().optional(),
        tone: z.string().optional(),
      }),
    },
    ({ props }) => {
      if (props.value !== undefined || props.label !== undefined) {
        return (
          <ReactiveStatView
            label={props.label}
            value={props.value}
            delta={props.delta}
            spark={props.spark}
            size={props.size}
            tone={props.tone}
          />
        )
      }
      return <>{render(props.sourceId)}</>
    },
  )

  const submitButton = createComponentImplementation(
    { name: 'SubmitButton', schema: z.object({ sourceId: z.string() }) },
    function SubmitButton({ props }) {
      const surface = useA2uiSurface()
      if (!surface) return null
      return <>{render(props.sourceId, officialFormSource(surface.dataModel, selections))}</>
    },
  )

  const cardHeader = createComponentImplementation(
    {
      name: 'CardHeader',
      schema: z.object({
        title: z.string().optional(),
        subtitle: z.string().optional(),
        nested: z.boolean().optional(),
      }),
    },
    ({ props }) => (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {props.title && (
          <div
            style={{
              ...(props.nested ? typography.subtitle : typography.title),
              color: 'var(--a2ui-color-on-surface)',
            }}
          >
            {props.title}
          </div>
        )}
        {props.subtitle && (
          <div
            style={{
              ...typography.caption,
              color: 'var(--a2ui-text-caption-color, #6b7280)',
            }}
          >
            {props.subtitle}
          </div>
        )}
      </div>
    ),
  )

  const conditionalGate = createComponentImplementation(
    {
      name: 'ConditionalGate',
      schema: z.object({ sourceId: z.string(), child: z.string() }),
    },
    function ConditionalGate({ props, buildChild }) {
      const surface = useA2uiSurface()
      const [, setTick] = useState(0)
      useEffect(() => {
        if (!surface) return
        return surface.dataModel.subscribe('/', () => setTick(t => t + 1)).unsubscribe
      }, [surface])
      const srcNode = getState().components.get(props.sourceId)
      const condition = srcNode?.['@when'] ?? srcNode?.when
      const data = surface?.dataModel.get<Record<string, unknown>>('/') ?? {}
      if (condition !== undefined && !evaluateDynamicBoolean(condition, data)) {
        return null
      }
      return <>{buildChild(props.child)}</>
    },
  )

  return new Catalog(DATA_CATALOG_ID, '1.0', [...simpleExtensions, statComponent, cardHeader, submitButton, conditionalGate])
}

function adaptComponentsForOfficial(
  components: Record<string, unknown>[],
  state: SurfaceState,
): Record<string, unknown>[] {
  return components.flatMap(node => {
    const sourceId = node.id
    const srcNode = typeof sourceId === 'string' ? state.components.get(sourceId) : undefined
    const component = srcNode?.component
    let adapted: Record<string, unknown> = node
    if (component === 'ImageGallery' || component === 'File') {
      adapted = { id: sourceId, component, '@catalogId': DATA_CATALOG_ID, sourceId }
    } else if (node.component === 'Button' && node['@checks']) {
      adapted = { id: sourceId, component: 'SubmitButton', '@catalogId': DATA_CATALOG_ID, sourceId }
    } else if (node.component === 'Stat' && node['@catalogId'] === DATA_CATALOG_ID) {
      const hasReactiveValue = isRecord(node.value) && ('@call' in node.value || '@path' in node.value)
      const hasReactiveLabel = isRecord(node.label) && ('@call' in node.label || '@path' in node.label)
      const hasReactiveDelta = isRecord(node.delta) && ('@call' in node.delta || '@path' in node.delta)
      if (hasReactiveValue || hasReactiveLabel || hasReactiveDelta) {
        adapted = {
          id: sourceId,
          component: 'Stat',
          '@catalogId': DATA_CATALOG_ID,
          sourceId,
          ...(node.label !== undefined ? { label: node.label } : {}),
          ...(node.value !== undefined ? { value: node.value } : {}),
          ...(node.delta !== undefined ? { delta: node.delta } : {}),
          ...(Array.isArray(node.spark) ? { spark: node.spark } : {}),
          ...(typeof node.size === 'string' ? { size: node.size } : {}),
          ...(typeof node.tone === 'string' ? { tone: node.tone } : {}),
        }
      } else {
        adapted = { id: sourceId, component: 'Stat', '@catalogId': DATA_CATALOG_ID, sourceId }
      }
    } else if (node['@catalogId'] === DATA_CATALOG_ID && node.component !== 'CardHeader') {
      adapted = { id: sourceId, component: node.component, '@catalogId': DATA_CATALOG_ID, sourceId }
    }

    if (typeof sourceId === 'string' && srcNode && (srcNode['@when'] !== undefined || srcNode.when !== undefined)) {
      const bodyId = `${sourceId}__when_body`
      return [
        { ...adapted, id: bodyId },
        { id: sourceId, component: 'ConditionalGate', '@catalogId': DATA_CATALOG_ID, sourceId, child: bodyId },
      ]
    }
    return [adapted]
  })
}

export function mountSurface({ state, onSubmit, renderExtension, defaultButtonLabel }: OfficialProps) {
  const built = state.snapshot
    ? { message: state.snapshot, selections: new Set(state.selectionPaths) }
    : buildOfficialMessage(state, defaultButtonLabel)
  if (!built) return null
  const extensions = dataCatalog(renderExtension, built.selections, () => state)
  const processor: MessageProcessor<ReactCatalogComponent> = new MessageProcessor<ReactCatalogComponent>([lensBasic, extensions], action => {
    const node = state.components.get(action.sourceComponentId)
    const extracted = extractActionEvent(node?.action)
    if (!node || !extracted) return
    const currentData = processor.model.surfacesMap.get(state.surfaceId)?.dataModel.get<Record<string, unknown>>('/') ?? {}
    const hiddenPaths = collectHiddenPaths(state, currentData)
    const values = { ...action.context }
    for (const [key, binding] of Object.entries(extracted.context)) {
      if (isBinding(binding) && hiddenPaths.has(binding['@path'])) {
        delete values[key]
        continue
      }
      const value = values[key]
      if (!isBinding(binding) || !built.selections.has(binding['@path'])) continue
      if (Array.isArray(value)) values[key] = value[0]
    }
    onSubmit(node, values)
  })
  const components = adaptComponentsForOfficial(built.message.createSurface.components, state)
  const savedDraft = getSurfaceDraft(state.surfaceId)?.dataModel
  const dataModel = savedDraft
    ? { ...built.message.createSurface.dataModel, ...savedDraft }
    : built.message.createSurface.dataModel
  const errors = processor.processMessagesWithErrors({
    ...built.message,
    createSurface: { ...built.message.createSurface, components, dataModel },
  })
  const surface = processor.model.surfacesMap.get(state.surfaceId)
  if (errors.length || !surface) {
    processor.dispose()
    return null
  }
  return { surface, processor }
}

/**
 * Persistent incremental Shadow DOM adapter for Google A2UI v1.0 surfaces.
 * Keeps one MessageProcessor alive across streaming chunks to prevent teardown flicker.
 */
export function OfficialAdapter(props: OfficialProps) {
  const [root, setRoot] = useState<ShadowRoot | null>(null)
  const [surface, setSurface] = useState<SurfaceModel<ReactCatalogComponent> | null>(null)
  const [failed, setFailed] = useState(false)
  const stateRef = useRef(props.state)
  const renderExtRef = useRef(props.renderExtension)
  const onSubmitRef = useRef(props.onSubmit)
  stateRef.current = props.state
  renderExtRef.current = props.renderExtension
  onSubmitRef.current = props.onSubmit

  const themeCss = useMemo(
    () => buildOfficialThemeCss(props.theme, props.accentColor),
    [props.theme, props.accentColor],
  )

  const processorRef = useRef<{
    surfaceId: string
    processor: MessageProcessor<ReactCatalogComponent>
    selections: Set<string>
    initialized: boolean
    unsubscribeDraft?: () => void
  } | null>(null)

  useEffect(() => {
    const built = props.state.snapshot
      ? { message: props.state.snapshot, selections: new Set(props.state.selectionPaths) }
      : buildOfficialMessage(props.state, props.defaultButtonLabel)
    if (!built) {
      setFailed(true)
      return
    }

    const components = adaptComponentsForOfficial(built.message.createSurface.components, props.state)
    const sid = props.state.surfaceId

    let holder = processorRef.current
    if (!holder || holder.surfaceId !== sid) {
      holder?.unsubscribeDraft?.()
      holder?.processor.dispose()

      const selections = new Set(built.selections)
      const extensions = dataCatalog(
        (id, form) => renderExtRef.current(id, form),
        selections,
        () => stateRef.current,
      )
      const processor: MessageProcessor<ReactCatalogComponent> = new MessageProcessor<ReactCatalogComponent>([lensBasic, extensions], action => {
        const currentState = stateRef.current
        const node = currentState.components.get(action.sourceComponentId)
        const extracted = extractActionEvent(node?.action)
        if (!node || !extracted) return
        const currentData = processor.model.surfacesMap.get(sid)?.dataModel.get<Record<string, unknown>>('/') ?? {}
        const hiddenPaths = collectHiddenPaths(currentState, currentData)
        const values = { ...action.context }
        for (const [key, binding] of Object.entries(extracted.context)) {
          if (isBinding(binding) && hiddenPaths.has(binding['@path'])) {
            delete values[key]
            continue
          }
          const value = values[key]
          if (!isBinding(binding) || !selections.has(binding['@path'])) continue
          if (Array.isArray(value)) values[key] = value[0]
        }
        onSubmitRef.current(node, values)
      })
      holder = { surfaceId: sid, processor, selections, initialized: false }
      processorRef.current = holder
    }

    if (!holder.initialized) {
      const savedDraft = getSurfaceDraft(sid)?.dataModel
      const dataModel = savedDraft
        ? { ...built.message.createSurface.dataModel, ...savedDraft }
        : built.message.createSurface.dataModel
      const errors = holder.processor.processMessagesWithErrors({
        ...built.message,
        createSurface: { ...built.message.createSurface, components, dataModel },
      })
      const model = holder.processor.model.surfacesMap.get(sid)
      if (errors.length || !model) {
        setFailed(true)
        return
      }
      holder.initialized = true
      holder.unsubscribeDraft = model.dataModel.subscribe('/', () => {
        try {
          const latest = model.dataModel.get<Record<string, unknown>>('/')
          if (latest && typeof latest === 'object') {
            updateSurfaceDraft(sid, cur => ({ ...cur, dataModel: latest }))
          }
        } catch {
          // Ignore transient read errors
        }
      }).unsubscribe
      setFailed(false)
      setSurface(model)
    } else {
      holder.processor.processMessagesWithErrors({
        version: '1.0',
        updateComponents: { surfaceId: sid, components },
      })
      if (Object.keys(built.message.createSurface.dataModel).length > 0 && props.state.final) {
        holder.processor.processMessagesWithErrors({
          version: '1.0',
          updateDataModel: {
            surfaceId: sid,
            path: '/',
            value: {
              ...(holder.processor.model.surfacesMap.get(sid)?.dataModel.get<Record<string, unknown>>('/') ?? {}),
              ...built.message.createSurface.dataModel,
            },
          },
        })
      }
      setFailed(false)
    }
  }, [props.state, props.defaultButtonLabel])

  useEffect(() => {
    return () => {
      const holder = processorRef.current
      holder?.unsubscribeDraft?.()
      holder?.processor.dispose()
      processorRef.current = null
    }
  }, [])

  if (failed || !surface) return <>{props.fallback}</>

  const locked =
    Boolean(props.state.submittedSummary) && !props.state.submittedSummary?.startsWith('__editable__:')

  return (
    <div
      className="dsh-lens-official"
      inert={locked}
      ref={host => {
        if (!host || host.shadowRoot) return
        const shadow = host.attachShadow({ mode: 'open' })
        injectBasicCatalogStyles(shadow)
        setRoot(shadow)
      }}
    >
      {root && createPortal(
        <div className="lens">
          <style>{themeCss}</style>
          <MarkdownComponentContext.Provider value={RichMarkdownText}>
            <A2uiSurface surface={surface} />
          </MarkdownComponentContext.Provider>
        </div>,
        root,
      )}
    </div>
  )
}
