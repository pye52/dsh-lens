import type { AssistantBlock } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { SurfaceState } from '../shared/reducer.js'
import { fileReferences, findUiHint } from '../shared/schema.js'

type ImageBlock = Extract<AssistantBlock, { kind: 'image' }>

export function galleryImages(
  blocks: readonly AssistantBlock[],
  surface?: Readonly<SurfaceState>,
): Map<string, ImageBlock> {
  const images = new Map<string, ImageBlock>()
  if (!surface?.final || !surface.rootId) return images
  const pending = new Set([surface.rootId])
  for (const id of pending) {
    const node = surface.components.get(id)
    if (!node) continue
    if (Array.isArray(node.children)) {
      for (const child of node.children) pending.add(child)
    } else if (typeof node.child === 'string') {
      pending.add(node.child)
    }
    if (Array.isArray(node.tabs)) {
      for (const tab of node.tabs) {
        if (typeof tab?.child === 'string') pending.add(tab.child)
      }
    }
    if (node.component !== 'ImageGallery') continue
    for (const { path } of fileReferences(node)) {
      const matches = blocks.filter((block): block is ImageBlock =>
        block.kind === 'image' && block.attachment.name === path,
      )
      if (matches.length === 1) images.set(path, matches[0])
    }
  }
  return images
}

export function displayBlocks(
  blocks: readonly AssistantBlock[],
  hideText: boolean,
  gallery?: ReadonlyMap<string, ImageBlock>,
): readonly AssistantBlock[] {
  if (gallery?.size) {
    blocks = blocks.filter(block =>
      block.kind !== 'image' || gallery.get(block.attachment.name ?? '') !== block,
    )
  }
  if (hideText) return blocks.filter(block => block.kind !== 'text')
  const raw = blocks.filter(block => block.kind === 'text').map(block => block.text).join('')
  const marker = findUiHint(raw)
  if (!marker) return blocks
  let offset = 0
  return blocks.flatMap((block): AssistantBlock[] => {
    if (block.kind !== 'text') return [block]
    const start = offset
    offset += block.text.length
    if (offset <= marker.start || start >= marker.end) return [block]
    const before = block.text.slice(0, Math.max(0, marker.start - start))
    const text = before + block.text.slice(marker.end - start)
    return text ? [{ ...block, text }] : []
  })
}
