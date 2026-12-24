import React from 'react'
import { cssVar } from './theme.js'
import { typography } from './typography.js'

const TOKEN_RE =
  /(`[^`\n]+`|\*\*[^*\n]+\*\*|==[^=\n]+==|~~[^~\n]+~~|\*[^*\s][^*\n]*\*|\[[^\]\n]+\]\([^)\n]+\))/g

function isSafeHref(url: string): boolean {
  const trimmed = url.trim()
  return /^(?:https?:\/\/|mailto:)/i.test(trimmed)
}

/**
 * Pure React inline Markdown renderer (zero innerHTML).
 * Supports **bold**, *italic*, ~~strike~~, ==highlight==, `code`, and safe [label](http(s)/mailto) links.
 */
export function parseInlineTokens(text: string): React.ReactNode[] {
  if (!text) return []
  const nodes: React.ReactNode[] = []
  let lastIndex = 0
  let key = 0
  TOKEN_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          style={{
            ...typography.mono,
            padding: '1px 5px',
            borderRadius: 4,
            background: cssVar.well,
            color: cssVar.text,
          }}
        >
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>)
    } else if (token.startsWith('==') && token.endsWith('==')) {
      nodes.push(
        <mark
          key={key++}
          style={{
            padding: '0 3px',
            borderRadius: 3,
            background: cssVar.badgeWarnBg,
            color: cssVar.text,
          }}
        >
          {token.slice(2, -2)}
        </mark>,
      )
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(<s key={key++}>{token.slice(2, -2)}</s>)
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>)
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]\n]+)\]\(([^)\n]+)\)$/.exec(token)
      if (linkMatch && isSafeHref(linkMatch[2])) {
        nodes.push(
          <a
            key={key++}
            href={linkMatch[2].trim()}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: cssVar.accent, textDecoration: 'underline', textUnderlineOffset: 2 }}
          >
            {linkMatch[1]}
          </a>,
        )
      } else {
        nodes.push(linkMatch ? linkMatch[1] : token)
      }
    } else {
      nodes.push(token)
    }
    lastIndex = match.index + token.length
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }
  return nodes
}

export const InlineRichText: React.FC<{ text: string; style?: React.CSSProperties }> = ({ text, style }) => {
  const hasToken = /[`*=~\[]/.test(text)
  return (
    <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', ...style }}>
      {hasToken ? parseInlineTokens(text) : text}
    </span>
  )
}

export function RichMarkdownText({ markdown }: { markdown: string }) {
  const hasHeading = /(?:^|\n)\s*#{1,3}\s+/.test(markdown)
  if (!hasHeading) {
    return (
      <span
        style={{
          ...typography.prose,
          fontFamily: 'inherit',
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
        }}
      >
        {/[`*=~\[]/.test(markdown) ? parseInlineTokens(markdown) : markdown}
      </span>
    )
  }

  const lines = markdown.split('\n')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {lines.map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return null
        const h12 = /^#{1,2}\s+(.+)$/.exec(trimmed)
        if (h12) {
          return (
            <div key={i} style={{ ...typography.h2, color: cssVar.text, marginTop: i > 0 ? 6 : 0 }}>
              {parseInlineTokens(h12[1])}
            </div>
          )
        }
        const h3 = /^###\s+(.+)$/.exec(trimmed)
        if (h3) {
          return (
            <div key={i} style={{ ...typography.h3, color: cssVar.text, marginTop: i > 0 ? 4 : 0 }}>
              {parseInlineTokens(h3[1])}
            </div>
          )
        }
        return (
          <div
            key={i}
            style={{
              ...typography.prose,
              fontFamily: 'inherit',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
            }}
          >
            {/[`*=~\[]/.test(line) ? parseInlineTokens(line) : line}
          </div>
        )
      })}
    </div>
  )
}
