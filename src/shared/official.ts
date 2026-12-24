/** Compile the Lens component tree into standard Google A2UI v1.0 messages. */
import { BASIC_CATALOG_ID, DATA_CATALOG_ID, type A2UIComponentNode } from './types.js'
import type { SurfaceState } from './reducer.js'
import { extractActionEvent, fileReferences, getByJsonPointer, isBinding, isRecord, setByJsonPointer } from './schema.js'

interface TreeAnalysis {
  nestedCards: Set<string>
  expandedCardChildren: Map<string, string[]>
  collapsedIds: Set<string>
}

function getChildIds(node: A2UIComponentNode): string[] {
  if (Array.isArray(node.children)) return node.children
  if (typeof node.child === 'string') return [node.child]
  return []
}

function analyzeComponentTree(state: SurfaceState): TreeAnalysis {
  const nestedCards = new Set<string>()
  const refCount = new Map<string, number>()
  const visited = new Set<string>()

  const walk = (id: string, hasCardAncestor: boolean): void => {
    if (visited.has(id)) return
    visited.add(id)
    const node = state.components.get(id)
    if (!node) return
    const isCard = node.component === 'Card'
    if (isCard && hasCardAncestor) nestedCards.add(id)
    const nextAncestor = hasCardAncestor || isCard
    for (const childId of getChildIds(node)) {
      refCount.set(childId, (refCount.get(childId) ?? 0) + 1)
      walk(childId, nextAncestor)
    }
    if (Array.isArray(node.tabs)) {
      for (const tab of node.tabs) {
        if (typeof tab?.child === 'string') {
          refCount.set(tab.child, (refCount.get(tab.child) ?? 0) + 1)
          walk(tab.child, nextAncestor)
        }
      }
    }
    if (typeof node.trigger === 'string') walk(node.trigger, nextAncestor)
    if (typeof node.content === 'string' && node.component === 'Modal') walk(node.content, nextAncestor)
  }

  walk(state.rootId ?? 'root', false)

  const expandedCardChildren = new Map<string, string[]>()
  const collapsedIds = new Set<string>()

  for (const node of state.components.values()) {
    if (node.component !== 'Card') continue
    if (!Array.isArray(node.children) || node.children.length !== 1) continue
    const onlyChild = state.components.get(node.children[0])
    if (onlyChild?.component === 'Stack' && onlyChild.props?.direction !== 'row' && Array.isArray(onlyChild.children)) {
      expandedCardChildren.set(node.id, onlyChild.children)
      if (refCount.get(onlyChild.id) === 1) {
        collapsedIds.add(onlyChild.id)
      }
    }
  }

  return { nestedCards, expandedCardChildren, collapsedIds }
}

const RESERVED_COPY_KEYS = new Set([
  'id',
  'component',
  '@catalogId',
  '@checks',
  'props',
  'action',
  '@when',
  'when',
  'lockMode',
])

function flatPropsOf(node: A2UIComponentNode): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (isRecord(node.props)) Object.assign(out, node.props)
  for (const [k, v] of Object.entries(node)) {
    if (RESERVED_COPY_KEYS.has(k) || v === undefined) continue
    out[k] = v
  }
  return out
}

function readNodeProp(node: A2UIComponentNode, key: string): unknown {
  if (key in node && node[key] !== undefined) return node[key]
  if (isRecord(node.props) && key in node.props) return node.props[key]
  return undefined
}

/** Build a standalone A2UI v1.0 snapshot and retain legacy Select paths needing scalar values on submission. */
export function buildOfficialMessage(state: SurfaceState, defaultButtonLabel = 'Confirm') {
  const components: Record<string, unknown>[] = []
  let dataModel = state.dataModel
  const selections = new Set<string>()
  const { nestedCards, expandedCardChildren, collapsedIds } = analyzeComponentTree(state)
  const addText = (id: string, text: unknown) => {
    components.push({ id, component: 'Text', text })
    return id
  }

  for (const node of state.components.values()) {
    const { id, component } = node
    const props = flatPropsOf(node)
    const checks = node['@checks'] ? { '@checks': node['@checks'] } : {}
    const children = Array.isArray(node.children) ? node.children : []

    switch (component) {
      case 'ImageGallery':
      case 'File': {
        // Keep shared snapshots readable on clients without the Web attachment renderer.
        const text = fileReferences(node).map(item =>
          [item.title, item.path, item.description].filter(Boolean).join(' · '),
        ).join('\n')
        addText(id, text)
        break
      }
      case 'Table':
      case 'Stat':
      case 'Chart':
      case 'Badge':
      case 'Callout':
      case 'Progress':
      case 'Steps':
      case 'KeyValue':
      case 'Quiz': {
        components.push({ ...props, id, component, '@catalogId': DATA_CATALOG_ID })
        break
      }
      case 'Card': {
        // Native A2UI v1.0 Card uses single `child` string
        if (typeof node.child === 'string' && !Array.isArray(node.children) && !props.title && !props.subtitle) {
          const isNested = nestedCards.has(id)
          if (isNested) {
            components.push({ id, component: 'Column', children: [node.child] })
          } else {
            components.push({
              id,
              component: 'Card',
              child: node.child,
              ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
            })
          }
          break
        }

        const cardChildren = expandedCardChildren.get(id) ?? (typeof node.child === 'string' ? [node.child] : children)
        const content: string[] = []
        const isNested = nestedCards.has(id)
        if (props.title || props.subtitle) {
          const headerId = `${id}_title`
          components.push({
            id: headerId,
            component: 'CardHeader',
            '@catalogId': DATA_CATALOG_ID,
            ...(props.title ? { title: String(props.title) } : {}),
            ...(props.subtitle ? { subtitle: String(props.subtitle) } : {}),
            ...(isNested ? { nested: true } : {}),
          })
          content.push(headerId)
        }
        content.push(...cardChildren)
        if (isNested) {
          components.push({ id, component: 'Column', children: content })
        } else if (content.length === 1) {
          components.push({ id, component, child: content[0] })
        } else {
          components.push({ id: `${id}_body`, component: 'Column', children: content })
          components.push({ id, component, child: `${id}_body` })
        }
        break
      }
      case 'Stack':
        if (collapsedIds.has(id)) break
        components.push({
          id,
          component: props.direction === 'row' ? 'Row' : 'Column',
          children,
          ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
        })
        break
      case 'Row':
      case 'Column':
      case 'List': {
        const out: Record<string, unknown> = { id, component }
        if (Array.isArray(node.children) || isRecord(node.children)) {
          out.children = node.children
        } else {
          out.children = []
        }
        if (props.justify !== undefined) out.justify = props.justify
        if (props.align !== undefined) out.align = props.align
        if (component === 'List' && props.direction !== undefined) out.direction = props.direction
        if (typeof props.weight === 'number') out.weight = props.weight
        components.push(out)
        break
      }
      case 'Tabs': {
        if (Array.isArray(node.tabs) && node.tabs.length > 0) {
          components.push({
            id,
            component: 'Tabs',
            tabs: node.tabs,
            ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
          })
        } else {
          const labels = Array.isArray(props.labels) ? props.labels : []
          const tabs = children.map((child, i) => ({ child, title: labels[i] ?? String(i + 1) }))
          components.push({ id, component: 'Tabs', tabs })
        }
        break
      }
      case 'Modal': {
        if (typeof node.trigger === 'string' && typeof node.content === 'string') {
          components.push({
            id,
            component: 'Modal',
            trigger: node.trigger,
            content: node.content,
            ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
          })
        }
        break
      }
      case 'Divider':
        components.push({
          id,
          component: 'Divider',
          ...(props.axis === 'vertical' || props.axis === 'horizontal' ? { axis: props.axis } : {}),
          ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
        })
        break
      case 'Text': {
        const variant = readNodeProp(node, 'variant')
        if (variant === 'h1' || variant === 'h2' || variant === 'h3' || variant === 'muted') {
          components.push({ ...props, id, component: 'StyledText', '@catalogId': DATA_CATALOG_ID })
        } else {
          components.push({
            id,
            component: 'Text',
            text: props.text ?? '',
            variant: variant === 'caption' ? 'caption' : 'body',
            ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
          })
        }
        break
      }
      case 'Icon':
      case 'Image':
      case 'Video':
      case 'AudioPlayer': {
        components.push({ ...props, id, component })
        break
      }
      case 'Button': {
        const child = typeof node.child === 'string'
          ? node.child
          : addText(`${id}_label`, props.label ?? node.action?.label ?? defaultButtonLabel)
        const extracted = extractActionEvent(node.action)
        const event = extracted
          ? { name: extracted.name, context: extracted.context }
          : { name: undefined, context: {} }
        const rawVariant = props.variant
        const variant =
          rawVariant === 'primary'
            ? 'primary'
            : rawVariant === 'borderless'
              ? 'borderless'
              : rawVariant === 'secondary' || rawVariant === 'default'
                ? 'default'
                : 'primary'
        components.push({
          id,
          component: 'Button',
          child,
          variant,
          action: { event },
          ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
          ...checks,
        })
        break
      }
      case 'CheckList': {
        const path = isBinding(props.items) ? props.items['@path'] : `/checklists/${id}`
        const items = getByJsonPointer(dataModel, path)
        if (!Array.isArray(items)) return null
        const ids = items.map((item, i) => {
          const child = `${id}_item_${i}`
          const value = { '@path': `${path}/${i}/checked` }
          components.push({ id: child, component: 'CheckBox', label: item.label, value, ...checks })
          return child
        })
        components.push({ id, component: 'Column', children: ids })
        break
      }
      case 'CheckBox': {
        const path = isBinding(props.value) ? props.value['@path'] : undefined
        if (path && getByJsonPointer(dataModel, path) === undefined) {
          dataModel = setByJsonPointer(dataModel, path, false)
        }
        components.push({
          id,
          component: 'CheckBox',
          label: props.label ?? '',
          value: props.value ?? (path ? { '@path': path } : false),
          ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
          ...checks,
        })
        break
      }
      case 'ChoicePicker': {
        const out: Record<string, unknown> = {
          id,
          component: 'ChoicePicker',
          options: Array.isArray(props.options) ? props.options : [],
          ...(props.label !== undefined ? { label: props.label } : {}),
          ...(props.variant !== undefined ? { variant: props.variant } : {}),
          ...(props.displayStyle !== undefined ? { displayStyle: props.displayStyle } : {}),
          ...(props.filterable !== undefined ? { filterable: props.filterable } : {}),
          ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
          ...checks,
        }
        if (isBinding(props.value)) {
          const path = props.value['@path']
          const val = getByJsonPointer(dataModel, path)
          if (val === undefined) {
            dataModel = setByJsonPointer(dataModel, path, [])
          } else if (!Array.isArray(val)) {
            dataModel = setByJsonPointer(dataModel, path, val === null || val === '' ? [] : [val])
          }
          out.value = { '@path': path }
        } else if (props.value !== undefined) {
          out.value = Array.isArray(props.value) ? props.value : [props.value]
        } else {
          out.value = []
        }
        components.push(out)
        break
      }
      case 'Select': {
        const path = isBinding(props.value) ? props.value['@path'] : `/inputs/${id}`
        const value = getByJsonPointer(dataModel, path)
        selections.add(path)
        dataModel = setByJsonPointer(dataModel, path, value == null || value === '' ? [] : [value])
        components.push({
          id,
          component: 'ChoicePicker',
          value: { '@path': path },
          options: props.options,
          label: props.label ?? '',
          ...checks,
        })
        break
      }
      case 'DateTimeInput': {
        const out: Record<string, unknown> = {
          id,
          component: 'DateTimeInput',
          value: props.value ?? '',
          ...(props.label !== undefined ? { label: props.label } : {}),
          ...(props.enableDate !== undefined ? { enableDate: props.enableDate } : {}),
          ...(props.enableTime !== undefined ? { enableTime: props.enableTime } : {}),
          ...(props.min !== undefined ? { min: props.min } : {}),
          ...(props.max !== undefined ? { max: props.max } : {}),
          ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
          ...checks,
        }
        if (isBinding(props.value) && getByJsonPointer(dataModel, props.value['@path']) === undefined) {
          dataModel = setByJsonPointer(dataModel, props.value['@path'], '')
        }
        components.push(out)
        break
      }
      case 'TextField':
      case 'Slider': {
        const slider = component === 'Slider'
        const path = isBinding(props.value) ? props.value['@path'] : (slider ? '/sliders/' : '/fields/') + id
        const min = Number(props.min ?? 0)
        const max = Number(props.max ?? 100)
        if (getByJsonPointer(dataModel, path) === undefined) {
          dataModel = setByJsonPointer(dataModel, path, slider ? min : '')
        }
        const rawStep = Number(props.step ?? 1)
        const steps = Number.isFinite(props.steps)
          ? Number(props.steps)
          : Math.max(1, Math.round((max - min) / (rawStep > 0 ? rawStep : 1)))
        components.push({
          id,
          component,
          label: props.label ?? '',
          value: { '@path': path },
          ...(typeof props.weight === 'number' ? { weight: props.weight } : {}),
          ...checks,
          ...(slider
            ? { min, max, steps }
            : {
                placeholder: props.placeholder ?? '',
                ...(props.variant === 'longText' || props.variant === 'number' || props.variant === 'shortText'
                  ? { variant: props.variant }
                  : {}),
                ...(typeof props.validationRegexp === 'string' ? { validationRegexp: props.validationRegexp } : {}),
              }),
        })
        break
      }
    }
  }

  const createSurface = { surfaceId: state.surfaceId, catalogId: BASIC_CATALOG_ID, components, dataModel }
  return { message: { version: '1.0' as const, createSurface }, selections }
}
