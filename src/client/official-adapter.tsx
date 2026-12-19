import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  A2uiSurface,
  createComponentImplementation,
  MarkdownComponentContext,
  useA2uiSurface,
  type MarkdownComponentProps,
  type ReactCatalogComponent,
} from '@a2ui/react'
import { Catalog, MessageProcessor, type DataModel } from '@a2ui/web_core'
import { basicCatalog, injectBasicCatalogStyles } from '@a2ui/web_core/catalogs/basic/v1'
import { z } from 'zod'
import { DATA_CATALOG_ID, type A2UIComponentNode } from '../shared/types.js'
import { typography } from './typography.js'
import { getByJsonPointer, isBinding, setByJsonPointer } from '../shared/schema.js'
import { plainTextStyle, type FormSource } from './catalog.js'
import { buildOfficialMessage } from '../shared/official.js'
export { buildOfficialMessage } from '../shared/official.js'
import type { SurfaceState } from '../shared/reducer.js'

export interface OfficialProps {
  state: SurfaceState
  renderExtension: (id: string, form?: FormSource) => React.ReactNode
  onSubmit: (node: A2UIComponentNode, context: Record<string, unknown>) => void
  fallback: React.ReactNode
  defaultButtonLabel?: string
}

const theme = `
  .lens {
    color-scheme: inherit;
    font-family: inherit;
    font-size: ${typography.body.fontSize}px;
    font-weight: ${typography.body.fontWeight};
    line-height: ${typography.body.lineHeight};
    --a2ui-color-background: var(--dsw-alias-bg-layer-1, #ffffff);
    --a2ui-color-surface: var(--dsw-alias-card-fill, #f8fafc);
    --a2ui-color-on-background: var(--dsw-alias-label-primary, #111827);
    --a2ui-color-on-surface: var(--a2ui-color-on-background);
    --a2ui-color-input: var(--a2ui-color-background);
    --a2ui-color-on-input: var(--a2ui-color-on-background);
    --a2ui-color-primary: var(--dsw-alias-state-business-primary, #2563eb);
    --a2ui-color-on-primary: var(--dsw-alias-label-on-color, #ffffff);
    --a2ui-color-primary-hover: color-mix(in oklab, var(--a2ui-color-primary) 88%, currentColor);
    --a2ui-color-secondary: var(--dsw-alias-bg-module-platform, #f3f4f6);
    --a2ui-color-on-secondary: var(--a2ui-color-on-background);
    --a2ui-color-secondary-hover: color-mix(in oklab, var(--a2ui-color-secondary) 90%, currentColor);
    --a2ui-color-border: var(--dsw-alias-border-l2, #e5e7eb);
    --a2ui-border-width: 1px;
    --a2ui-border: 1px solid var(--a2ui-color-border);
    --a2ui-text-caption-color: var(--dsw-alias-label-secondary, #6b7280);
    --a2ui-textfield-color-error: var(--dsw-alias-state-error-primary, #dc2626);
    --a2ui-choicepicker-color-error: var(--dsw-alias-state-error-primary, #dc2626);
    --a2ui-checkbox-color-error: var(--dsw-alias-state-error-primary, #dc2626);
    --a2ui-slider-color-error: var(--dsw-alias-state-error-primary, #dc2626);
    --a2ui-spacing-xs: 4px;
    --a2ui-spacing-s: 6px;
    --a2ui-spacing-m: 10px;
    --a2ui-spacing-l: 16px;
    --a2ui-spacing-xl: 24px;
    --a2ui-column-gap: 12px;
    --a2ui-row-gap: 12px;
    --a2ui-border-radius: 8px;
    --a2ui-font-size: ${typography.body.fontSize}px;
    --a2ui-font-size-xs: 12px;
    --a2ui-font-size-s: 13px;
    --a2ui-font-size-m: var(--a2ui-font-size);
    --a2ui-font-size-l: 16px;
    --a2ui-font-size-xl: 18px;
    --a2ui-font-size-2xl: 20px;
    --a2ui-line-height-headings: 1.3;
    --a2ui-line-height-body: ${typography.body.lineHeight};
    --a2ui-label-font-size: 13px;
    --a2ui-label-font-weight: 500;
    --a2ui-card-margin: 0;
    --a2ui-card-padding: 16px 18px;
    --a2ui-card-border-radius: 12px;
    --a2ui-card-box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
    --a2ui-textfield-padding: 9px 12px;
    --a2ui-textfield-border-radius: 8px;
    --a2ui-button-margin: 4px 0 0 0;
    --a2ui-button-border-radius: 8px;
    --a2ui-button-padding: 8px 16px;
    --a2ui-button-font-weight: 500;
    --a2ui-checkbox-margin: 0;
    --a2ui-checkbox-label-font-weight: 400;
    --a2ui-choicepicker-label-font-weight: 400;
    --a2ui-slider-margin: 0;
    --a2ui-slider-label-font-weight: 500;
    --a2ui-tabs-border: 1px solid var(--a2ui-color-border);
    --a2ui-tabs-header-color: var(--dsw-alias-label-secondary, #6b7280);
  }

  .lens .a2ui-tab-bar {
    overflow-x: auto;
    white-space: nowrap;
  }

  .lens .a2ui-tab-button {
    font-family: inherit;
    font-size: ${typography.tab.fontSize}px;
    font-weight: ${typography.tab.fontWeight};
  }

  .lens .a2ui-tab-button-active {
    font-weight: ${typography.activeTabWeight};
  }

  .lens a2ui-basic-row {
    flex-wrap: wrap;
    align-items: stretch;
  }

  .lens a2ui-basic-row > a2ui-card {
    flex: 1 1 220px;
    min-width: 0;
  }
`

const basic = basicCatalog.copyWith({
  functions: [...basicCatalog.functions.values()].filter(fn => fn.name !== 'openUrl'),
})

function PlainText({ markdown }: MarkdownComponentProps) {
  return <span style={plainTextStyle}>{markdown}</span>
}

export function officialFormSource(model: DataModel, selections: ReadonlySet<string>): FormSource {
  return {
    read() {
      let data = model.get<Record<string, unknown>>('/')
      // ChoicePicker stores a single selection in an array. Lens bindings use the scalar value.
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

function dataCatalog(render: OfficialProps['renderExtension'], selections: ReadonlySet<string>) {
  const extensionComponents = ['Table', 'Chart', 'Stat', 'Badge', 'StyledText', 'ImageGallery', 'File'].map(name =>
    createComponentImplementation(
      { name, schema: z.object({ sourceId: z.string() }) },
      ({ props }) => <>{render(props.sourceId)}</>,
    ),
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
  return new Catalog(DATA_CATALOG_ID, '1.0', [...extensionComponents, cardHeader, submitButton])
}

export function mountSurface({ state, onSubmit, renderExtension, defaultButtonLabel }: OfficialProps) {
  const built = state.snapshot
    ? { message: state.snapshot, selections: new Set(state.selectionPaths) }
    : buildOfficialMessage(state, defaultButtonLabel)
  if (!built) return null
  const extensions = dataCatalog(renderExtension, built.selections)
  const processor = new MessageProcessor<ReactCatalogComponent>([basic, extensions], action => {
    const node = state.components.get(action.sourceComponentId)
    if (!node?.action) return
    const values = { ...action.context }
    for (const [key, binding] of Object.entries(node.action.context ?? {})) {
      const value = values[key]
      if (!isBinding(binding) || !built.selections.has(binding['@path'])) continue
      if (Array.isArray(value)) values[key] = value[0]
    }
    onSubmit(node, values)
  })
  // The Web submit button explains validation errors on click.
  const components = built.message.createSurface.components.map(node => {
    const sourceId = node.id
    const component = typeof sourceId === 'string' ? state.components.get(sourceId)?.component : undefined
    if (component === 'ImageGallery' || component === 'File') {
      return { id: sourceId, component, '@catalogId': DATA_CATALOG_ID, sourceId }
    }
    if (node.component === 'Button' && node['@checks']) {
      return { id: sourceId, component: 'SubmitButton', '@catalogId': DATA_CATALOG_ID, sourceId }
    }
    if (node['@catalogId'] === DATA_CATALOG_ID && node.component !== 'CardHeader') {
      return { id: sourceId, component: node.component, '@catalogId': DATA_CATALOG_ID, sourceId }
    }
    return node
  })
  const errors = processor.processMessagesWithErrors({
    ...built.message,
    createSurface: { ...built.message.createSurface, components },
  })
  const surface = processor.model.surfacesMap.get(state.surfaceId)
  if (errors.length || !surface) {
    processor.dispose()
    return null
  }
  return { surface, processor }
}

export function OfficialAdapter(props: OfficialProps) {
  const [root, setRoot] = useState<ShadowRoot | null>(null)
  const instance = useMemo(() => mountSurface(props), [props.state, props.defaultButtonLabel])
  useEffect(() => () => instance?.processor.dispose(), [instance])
  if (!instance) return props.fallback
  return (
    <div
      className="dsh-lens-official"
      inert={Boolean(props.state.submittedSummary)}
      ref={host => {
        if (!host || host.shadowRoot) return
        const shadow = host.attachShadow({ mode: 'open' })
        injectBasicCatalogStyles(shadow)
        setRoot(shadow)
      }}
    >
      {root && createPortal(
        <div className="lens">
          <style>{theme}</style>
          <MarkdownComponentContext.Provider value={PlainText}>
            <A2uiSurface surface={instance.surface} />
          </MarkdownComponentContext.Provider>
        </div>,
        root,
      )}
    </div>
  )
}
