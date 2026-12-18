/** Compile the Lens component tree into A2UI 1.0 for both Web and Flutter. */
import { BASIC_CATALOG_ID, DATA_CATALOG_ID } from './types.js'
import type { SurfaceState } from './reducer.js'
import { fileReferences, getByJsonPointer, isBinding, setByJsonPointer } from './schema.js'

interface TreeAnalysis {
  nestedCards: Set<string>
  expandedCardChildren: Map<string, string[]>
  collapsedIds: Set<string>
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
    for (const childId of node.children ?? []) {
      refCount.set(childId, (refCount.get(childId) ?? 0) + 1)
      walk(childId, nextAncestor)
    }
  }

  walk(state.rootId ?? 'root', false)

  const expandedCardChildren = new Map<string, string[]>()
  const collapsedIds = new Set<string>()

  for (const node of state.components.values()) {
    if (node.component !== 'Card') continue
    const children = node.children ?? []
    if (children.length !== 1) continue
    const onlyChild = state.components.get(children[0])
    if (onlyChild?.component === 'Stack' && onlyChild.props?.direction !== 'row') {
      expandedCardChildren.set(node.id, onlyChild.children ?? [])
      if (refCount.get(onlyChild.id) === 1) {
        collapsedIds.add(onlyChild.id)
      }
    }
  }

  return { nestedCards, expandedCardChildren, collapsedIds }
}

/** Build a standalone snapshot and retain the paths that need scalar values on submission. */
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
    const { id, component, props = {}, children = [] } = node
    const checks = node['@checks'] ? { '@checks': node['@checks'] } : {}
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
        components.push({ ...props, id, component, '@catalogId': DATA_CATALOG_ID })
        break
      case 'Card': {
        const cardChildren = expandedCardChildren.get(id) ?? children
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
        components.push({ id, component: props.direction === 'row' ? 'Row' : 'Column', children })
        break
      case 'Tabs': {
        const labels = Array.isArray(props.labels) ? props.labels : []
        const tabs = children.map((child, i) => ({ child, title: labels[i] ?? String(i + 1) }))
        components.push({ id, component, tabs })
        break
      }
      case 'Divider':
        components.push({ id, component })
        break
      case 'Text': {
        const variant = props.variant
        if (variant === 'h1' || variant === 'h2' || variant === 'caption' || variant === 'muted') {
          components.push({ ...props, id, component: 'StyledText', '@catalogId': DATA_CATALOG_ID })
        } else {
          components.push({
            id,
            component: 'Text',
            text: props.text ?? '',
            variant: 'body',
          })
        }
        break
      }
      case 'Button': {
        const child = addText(`${id}_label`, props.label ?? node.action?.label ?? defaultButtonLabel)
        const event = { name: node.action?.event, context: node.action?.context ?? {} }
        const variant = props.variant === 'secondary' ? 'default' : 'primary'
        components.push({ id, component, child, variant, action: { event }, ...checks })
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
      case 'TextField':
      case 'Slider': {
        const slider = component === 'Slider'
        const path = isBinding(props.value) ? props.value['@path'] : (slider ? '/sliders/' : '/fields/') + id
        const min = Number(props.min ?? 0)
        const max = Number(props.max ?? 100)
        if (getByJsonPointer(dataModel, path) === undefined) {
          dataModel = setByJsonPointer(dataModel, path, slider ? min : '')
        }
        const steps = Math.max(1, Math.round((max - min) / Number(props.step ?? 1)))
        components.push({
          id,
          component,
          label: props.label ?? '',
          value: { '@path': path },
          ...checks,
          ...(slider ? { min, max, steps } : { placeholder: props.placeholder ?? '' }),
        })
        break
      }
    }
  }

  const createSurface = { surfaceId: state.surfaceId, catalogId: BASIC_CATALOG_ID, components, dataModel }
  return { message: { version: '1.0' as const, createSurface }, selections }
}
