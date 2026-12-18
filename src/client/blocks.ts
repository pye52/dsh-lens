import type { AssistantBlock } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { SurfaceState } from '../shared/reducer.js'
import { fileReferences, stripUiHintPrefix } from '../shared/schema.js'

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
    for (const child of node.children ?? []) pending.add(child)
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
  let skip = raw.length - stripUiHintPrefix(raw).length
  if (!skip) return blocks
  return blocks.flatMap((block): AssistantBlock[] => {
    if (!skip || block.kind !== 'text') return [block]
    const text = block.text.slice(skip)
    skip -= block.text.length - text.length
    return text ? [{ ...block, text }] : []
  })
}
