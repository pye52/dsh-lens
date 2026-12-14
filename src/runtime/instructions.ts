import type { ContentBlock, UserMessage } from '@deepseek-ai/dsh-llm'

interface LensInput {
  messages: UserMessage[]
  instructions: string
}

export function splitLensInput(messages: readonly UserMessage[]): LensInput | 'invalid' | undefined {
  const cleaned: UserMessage[] = []
  const instructions: string[] = []

  for (const message of messages) {
    if (message.source.kind !== 'user') {
      cleaned.push(message)
      continue
    }
    const first = message.content.find(block => block.type === 'text')
    if (!first || first.text.startsWith('[A2UI Action]')) {
      cleaned.push(message)
      continue
    }

    const before = instructions.length
    const content: ContentBlock[] = []
    for (const block of message.content) {
      if (block.type !== 'text') {
        content.push(block)
        continue
      }
      const result = splitText(block.text, instructions)
      if (result === null) return 'invalid'
      if (result === block.text) content.push(block)
      else if (result.trim()) content.push({ ...block, text: result })
    }

    if (instructions.length === before) {
      cleaned.push(message)
    } else if (content.some(block => block.type !== 'text' || block.text.trim())) {
      cleaned.push({ ...message, content })
    }
  }

  if (!instructions.length) return undefined
  return { messages: cleaned, instructions: instructions.filter(Boolean).join('\n') }
}

function splitText(text: string, instructions: string[]): string | null {
  let offset = 0
  let body = ''
  let inside = false
  for (const match of text.matchAll(/<\/?lens>/g)) {
    const opening = match[0] === '<lens>'
    if (opening === inside) return null
    const part = text.slice(offset, match.index)
    if (opening) body += part
    else instructions.push(part.trim())
    inside = opening
    offset = match.index + match[0].length
  }
  if (inside) return null
  return body + text.slice(offset)
}
