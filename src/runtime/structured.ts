import { isImagePath, isRecord } from '../shared/schema.js'
import type { LensHintType } from '../shared/types.js'

export function presentedImageTurn({ type, data }: { type: string; data: unknown }): number | undefined {
  if (type !== 'deliverables/presented' || !isRecord(data)) return
  if (typeof data.turn !== 'number' || !Array.isArray(data.files)) return
  const hasImage = data.files.some(file =>
    isRecord(file) && typeof file.path === 'string' && isImagePath(file.path),
  )
  if (hasImage) return data.turn
}

export function requestsLiteralOutput(query: string): boolean {
  if (/纯文[本字]|原样输出|代码块|(?:仅|只)(?:返回|输出)代码/.test(query)) return true
  if (/(?:输出|返回|提供|给出|展示|贴出)(?:完整|原始|页面|项目|的|\s)*(?:源码|源代码)/.test(query)) return true
  if (/不要(?:生成|使用)?\s*(?:卡片|界面|A2UI|UI)/i.test(query)) return true
  if (/\b(?:plain text|raw markdown|no ui|code only|source code only)\b/i.test(query)) return true
  if (/\b(?:return|output|provide|show|give)\s+(?:(?:me|the|full|raw|original|only)\s+)*source code\b/i.test(query)) return true
  return /(?:只|仅|原始|纯)\s*(?:输出|返回|提供|使用)?\s*(?:markdown|json|csv|xml|html|yaml)\b/i.test(query)
}

function isTableHeader(header: string, divider: string): boolean {
  if (!divider.includes('|') || !header.includes('|')) return false
  const cells = divider.replace(/^\||\|$/g, '').split('|')
  if (cells.length < 2 || !cells.every(cell => /^\s*:?-+:?\s*$/.test(cell))) return false
  const titles = header.replace(/^\||\|$/g, '').split('|')
  return titles.length === cells.length && titles.some(title => title.trim())
}

export function structuredHint(text: string, hasImage: boolean): LensHintType | undefined {
  let fence = ''
  let headings = 0
  let previous = ''
  let table = false
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (fence) {
      if (line.startsWith(fence) && /^(?:`+|~+)$/.test(line)) fence = ''
      continue
    }
    const marker = /^(?:`{3,}|~{3,})/.exec(line)
    if (marker) {
      fence = marker[0]
      previous = ''
      continue
    }
    if (/^#{1,6}\s+\S/.test(line)) headings++
    if (isTableHeader(previous, line)) table = true
    previous = line
  }
  if (table) return hasImage || headings >= 2 ? 'auto' : 'table'
  if (hasImage && headings >= 2) return 'auto'
}
