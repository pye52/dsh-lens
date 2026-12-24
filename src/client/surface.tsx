import React, { Component, useEffect, useState, useSyncExternalStore } from 'react'
import { extractActionEvent, getByJsonPointer, isBinding } from '../shared/schema.js'
import { collectHiddenPaths, evaluateDynamicBoolean } from '../shared/functions.js'
import type { SurfaceStore } from '../shared/reducer.js'
import type { A2UIActionPayload, A2UIComponentNode, LensHintType, LensRenderer, LensThemePresetName } from '../shared/types.js'
import { CATALOG_REGISTRY, type FormSource } from './catalog.js'
import { useLensT } from './locale.js'
import { LENS_MOTION_CSS, LensSkeleton } from './skeleton.js'
import { buildThemeVariables, cssVar, LENS_INTERACTION_CSS } from './theme.js'

type OfficialModule = typeof import('./official-adapter.js')
declare const require: { async: (path: string) => Promise<OfficialModule> }

let officialModule: Promise<OfficialModule | null> | undefined

function loadOfficial() {
  return officialModule ??= require.async('./client.official.js').catch(() => null)
}

const Official = React.lazy(async () => {
  const module = await loadOfficial()
  return { default: module?.OfficialAdapter ?? (({ fallback }) => <>{fallback}</>) }
})

const MAX_RENDER_DEPTH = 16

export interface LensErrorBoundaryProps {
  fallback?: React.ReactNode
  children: React.ReactNode
}

interface LensErrorBoundaryState {
  hasError: boolean
}

/**
 * Isolates unexpected A2UI rendering failures so the host chat transcript stays intact.
 */
export class LensErrorBoundary extends Component<LensErrorBoundaryProps, LensErrorBoundaryState> {
  state: LensErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): LensErrorBoundaryState {
    return { hasError: true }
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback ?? null
    }
    return this.props.children
  }
}

export interface LensSurfaceProps {
  store: SurfaceStore
  renderer?: LensRenderer
  hint?: LensHintType
  theme?: LensThemePresetName
  accentColor?: string
  mainStreaming?: boolean
  onAction: (payload: A2UIActionPayload) => void | Promise<boolean>
}

export const LensSurface: React.FC<LensSurfaceProps> = ({
  store,
  onAction,
  renderer,
  hint,
  theme,
  accentColor,
  mainStreaming,
}) => {
  const t = useLensT()
  const [failed, setFailed] = useState(false)
  const themeVars = buildThemeVariables(theme, accentColor) as React.CSSProperties
  useEffect(() => {
    if (renderer === 'official-shadow') void loadOfficial()
  }, [renderer])
  useSyncExternalStore(
    (cb) => store.subscribeMeta(cb),
    () => store.getVersion(),
    () => store.getVersion(),
  )
  const snap = store.getSnapshot()

  if (!snap.rootId) {
    if (mainStreaming) {
      return (
        <div
          className="dsh-lens-surface"
          data-lens-theme={theme ?? 'oxide'}
          data-lens-drafting="true"
          role="status"
          aria-label={t('surface.drafting')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 12,
            color: cssVar.muted,
            ...themeVars,
          }}
        >
          <style>{LENS_MOTION_CSS}</style>
          <span className="dsh-lens-status-dot" aria-hidden="true" />
          <span>{t('surface.drafting')}</span>
        </div>
      )
    }
    return (
      <div className="dsh-lens-surface" data-lens-theme={theme ?? 'oxide'} style={themeVars}>
        <LensSkeleton hint={hint} statusLabel={t('surface.building')} />
      </div>
    )
  }

  const isEditableSubmitted = Boolean(snap.submittedSummary?.startsWith('__editable__:'))
  const displaySummary = isEditableSubmitted
    ? snap.submittedSummary!.slice('__editable__:'.length)
    : snap.submittedSummary
  const interactionLocked = !snap.final || (Boolean(snap.submittedSummary) && !isEditableSubmitted)

  const submit = (node: A2UIComponentNode, resolvedContext: Record<string, unknown>) => {
    const extracted = extractActionEvent(node.action)
    if (!snap.final || !extracted) return
    if (snap.submittedSummary && !isEditableSubmitted) return
    setFailed(false)
    const label = node.action?.label ?? (node.props?.label as string | undefined) ?? extracted.name
    const pairs = Object.entries(resolvedContext)
      .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
      .join(' · ')
    const summary = pairs ? t('surface.summaryWithContext', { label, pairs }) : label
    const editable = node.lockMode === 'editable'

    store.markSubmitted(editable ? `__editable__:${summary}` : summary)
    const result = onAction({
      surfaceId: snap.surfaceId,
      action: extracted.name,
      sourceComponentId: node.id,
      timestamp: new Date().toISOString(),
      summary,
      context: resolvedContext,
    })
    result?.catch(() => false).then(accepted => {
      if (!accepted) {
        store.markSubmitted(undefined)
        setFailed(true)
      }
    })
  }

  const handleTriggerAction = (node: A2UIComponentNode, data: Record<string, unknown>) => {
    const extracted = extractActionEvent(node.action)
    if (interactionLocked || !extracted) return
    const hiddenPaths = collectHiddenPaths(snap, data)
    const resolvedContext: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(extracted.context)) {
      if (isBinding(val) && hiddenPaths.has(val['@path'])) continue
      resolvedContext[key] = isBinding(val) ? getByJsonPointer(data, val['@path']) : val
    }
    submit(node, resolvedContext)
  }

  const renderNode = (
    id: string, depth: number, visited: Set<string>, form?: FormSource,
  ): React.ReactNode => {
    if (depth > MAX_RENDER_DEPTH || visited.has(id)) return null
    const node = snap.components.get(id)
    if (!node) {
      return !snap.final ? (
        <div
          className="dsh-lens-shimmer"
          style={{
            height: 24,
            borderRadius: 6,
            background: `linear-gradient(90deg, ${cssVar.well} 25%, ${cssVar.shimmer} 50%, ${cssVar.well} 75%)`,
            backgroundSize: '200% 100%',
          }}
        />
      ) : null
    }
    const condition = node['@when'] ?? node.when
    if (condition !== undefined && !evaluateDynamicBoolean(condition, snap.dataModel)) {
      return null
    }
    const Comp = CATALOG_REGISTRY[node.component]
    if (!Comp) return null

    const nextVisited = new Set(visited)
    nextVisited.add(id)

    return (
      <Comp
        node={node}
        store={store}
        form={form}
        interactionLocked={interactionLocked}
        onTriggerAction={handleTriggerAction}
        renderChild={(childId) => renderNode(childId, depth + 1, nextVisited)}
      />
    )
  }

  const renderExtension = (id: string, form?: FormSource) => renderNode(id, 0, new Set(), form)
  const native = renderExtension(snap.rootId)
  return (
    <div
      className="dsh-lens-surface"
      data-lens-theme={theme ?? 'oxide'}
      style={{ display: 'flex', flexDirection: 'column', gap: 10, ...themeVars }}
    >
      <style data-lens-interactions="true">{LENS_INTERACTION_CSS}</style>
      {!snap.final && <style>{LENS_MOTION_CSS}</style>}
      {renderer === 'official-shadow' ? (
        <LensErrorBoundary fallback={native}>
          <React.Suspense fallback={native}>
            <Official
              state={snap}
              renderExtension={renderExtension}
              onSubmit={submit}
              fallback={native}
              defaultButtonLabel={t('button.defaultLabel')}
              theme={theme}
              accentColor={accentColor}
            />
          </React.Suspense>
        </LensErrorBoundary>
      ) : native}
      {failed && (
        <span
          role="alert"
          style={{
            fontSize: 12.5,
            padding: '6px 10px',
            borderRadius: 8,
            background: cssVar.badgeDangerBg,
            color: cssVar.badgeDangerText,
            border: `1px solid ${cssVar.badgeDangerText}`,
          }}
        >
          {t('surface.submitFailed')}
        </span>
      )}
      {!snap.final && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: cssVar.muted }}>
          <span className="dsh-lens-status-dot" aria-hidden="true" />
          <span>{t('surface.streaming')}</span>
        </div>
      )}
      {displaySummary && (
        <div
          style={{
            fontSize: 12.5,
            padding: '6px 10px',
            borderRadius: 8,
            border: `1px solid ${cssVar.border}`,
            background: cssVar.well,
            color: cssVar.muted,
          }}
        >
          {t(isEditableSubmitted ? 'surface.submittedEditable' : 'surface.submitted', { summary: displaySummary })}
        </div>
      )}
    </div>
  )
}

/**
 * Formats an A2UI action into the plain user message enqueued back to the main agent.
 */
export function formatActionUserMessage(payload: A2UIActionPayload): string {
  return `[A2UI Action] ${payload.summary}\n\`\`\`json\n${JSON.stringify(payload)}\n\`\`\``
}

/**
 * Compact capsule renderer for [A2UI Action] user messages in the chat transcript.
 */
export const LensActionCapsule: React.FC<{ rawText: string }> = ({ rawText }) => {
  const [expanded, setExpanded] = useState(false)
  const firstLine = rawText.split('\n')[0].replace(/^\[A2UI Action\]\s*/, '')
  return (
    <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, maxWidth: '100%' }}>
      <button
        className="lens-pill-btn"
        type="button"
        onClick={() => setExpanded((v) => !v)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 12px',
          borderRadius: 999,
          border: `1px solid ${cssVar.border}`,
          background: cssVar.well,
          color: cssVar.text,
          fontSize: 12.5,
          cursor: 'pointer',
        }}
      >
        <span>⚡ {firstLine}</span>
        <span style={{ opacity: 0.6 }}>{expanded ? '▴' : '▾'}</span>
      </button>
      {expanded && (
        <pre
          className="lens-tab-panel"
          style={{
            margin: 0,
            padding: 8,
            borderRadius: 6,
            fontSize: 11.5,
            background: cssVar.well,
            color: cssVar.text,
            border: `1px solid ${cssVar.border}`,
            overflowX: 'auto',
            maxWidth: '100%',
          }}
        >
          {rawText}
        </pre>
      )}
    </div>
  )
}
