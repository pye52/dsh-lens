import React, { Component, useEffect, useState, useSyncExternalStore } from 'react'
import { getByJsonPointer, isBinding } from '../shared/schema.js'
import type { SurfaceStore } from '../shared/reducer.js'
import type { A2UIActionPayload, A2UIComponentNode, LensRenderer } from '../shared/types.js'
import { CATALOG_REGISTRY, type FormSource } from './catalog.js'
import { useLensT } from './locale.js'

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
  onAction: (payload: A2UIActionPayload) => void | Promise<boolean>
}

export const LensSurface: React.FC<LensSurfaceProps> = ({ store, onAction, renderer }) => {
  const t = useLensT()
  const [failed, setFailed] = useState(false)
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
    return (
      <div
        style={{
          padding: 14,
          borderRadius: 10,
          background: 'var(--dsw-alias-card-fill, #f6f7f9)',
          border: '0.5px solid var(--dsw-alias-border-l2, #e5e7eb)',
          color: 'var(--dsw-alias-label-secondary, #6b7280)',
          fontSize: 13,
        }}
      >
        {t('surface.building')}
      </div>
    )
  }

  const interactionLocked = !snap.final || Boolean(snap.submittedSummary)

  const submit = (node: A2UIComponentNode, resolvedContext: Record<string, unknown>) => {
    if (!snap.final || snap.submittedSummary || !node.action) return
    setFailed(false)
    const label = node.action.label ?? (node.props?.label as string | undefined) ?? node.action.event
    const pairs = Object.entries(resolvedContext)
      .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
      .join(' · ')
    const summary = pairs ? t('surface.summaryWithContext', { label, pairs }) : label

    store.markSubmitted(summary)
    const result = onAction({
      surfaceId: snap.surfaceId,
      action: node.action.event,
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
    if (interactionLocked || !node.action) return
    const resolvedContext: Record<string, unknown> = {}
    if (node.action.context) {
      for (const [key, val] of Object.entries(node.action.context)) {
        resolvedContext[key] = isBinding(val) ? getByJsonPointer(data, val['@path']) : val
      }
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
          style={{
            height: 24,
            borderRadius: 6,
            background: 'var(--dsw-alias-bg-skeleton, rgba(0, 0, 0, 0.04))',
          }}
        />
      ) : null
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
    <div className="dsh-lens-surface" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {renderer === 'official-shadow' && snap.final ? (
        <LensErrorBoundary fallback={native}>
          <React.Suspense fallback={native}>
            <Official
              state={snap}
              renderExtension={renderExtension}
              onSubmit={submit}
              fallback={native}
              defaultButtonLabel={t('button.defaultLabel')}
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
            background: 'var(--dsw-alias-file-diff-deleted-bg, #fee2e2)',
            color: 'var(--dsw-alias-state-error-primary, #b91c1c)',
            border: '1px solid var(--dsw-alias-state-error-primary, #fca5a5)',
          }}
        >
          {t('surface.submitFailed')}
        </span>
      )}
      {!snap.final && (
        <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-secondary, #6b7280)' }}>{t('surface.streaming')}</div>
      )}
      {snap.submittedSummary && (
        <div
          style={{
            fontSize: 12.5,
            padding: '6px 10px',
            borderRadius: 8,
            border: '1px solid var(--dsw-alias-border-l2, #e5e7eb)',
            background: 'var(--dsw-alias-card-fill, #f3f4f6)',
            color: 'var(--dsw-alias-label-secondary, #4b5563)',
          }}
        >
          {t('surface.submitted', { summary: snap.submittedSummary })}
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
        type="button"
        onClick={() => setExpanded((v) => !v)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 12px',
          borderRadius: 999,
          border: '0.5px solid var(--dsw-alias-border-l2, #e5e7eb)',
          background: 'var(--dsw-alias-card-fill, #f6f7f9)',
          color: 'var(--dsw-alias-label-primary, #111827)',
          fontSize: 12.5,
          cursor: 'pointer',
        }}
      >
        <span>⚡ {firstLine}</span>
        <span style={{ opacity: 0.6 }}>{expanded ? '▴' : '▾'}</span>
      </button>
      {expanded && (
        <pre
          style={{
            margin: 0,
            padding: 8,
            borderRadius: 6,
            fontSize: 11.5,
            background: 'var(--dsw-alias-markdown-code-block, #f6f7f9)',
            color: 'var(--dsw-alias-label-primary, #111827)',
            border: '0.5px solid var(--dsw-alias-border-l2, #e5e7eb)',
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
