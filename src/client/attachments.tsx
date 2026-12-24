import React, { createContext, useContext, useState } from 'react'
import type { MarkdownFileMentions } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { fileReferences, type FileReference } from '../shared/schema.js'
import type { ComponentRenderProps } from './catalog.js'
import { useLensT } from './locale.js'
import { cssVar } from './theme.js'
import { typography } from './typography.js'

interface Attachment {
  url?: string
  open?: () => void
  image?: React.ReactNode
}

export const AttachmentContext = createContext<(path: string) => Attachment>(() => ({}))

export function workspaceAttachment(
  path: string,
  original: string,
  mentions: MarkdownFileMentions | undefined,
  resolve: ((path: string) => string | undefined) | undefined,
  openFile: (path: string) => void,
): Attachment {
  const file = mentions?.resolve(path)
  if (file) return { url: resolve?.(file.title), open: file.open }

  // Some screenshot tools write files without reporting them to the turn's file tracker.
  const parts = path.split(/[/\\]/)
  if (parts.length < 2 || !parts[0] || parts.includes('..')) return {}
  if (/^[a-z]:/i.test(path)) return {}
  const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const reference = new RegExp('(?:^|[\\s`"\'（(【<：:])' + escaped + '(?=$|[\\s`"\'（）()】>，。；,;])')
  if (!reference.test(original)) return {}
  return { url: resolve?.(path), open: () => openFile(path) }
}

const border = `1px solid ${cssVar.border}`
const muted = cssVar.muted
const accent = cssVar.accent
const tile: React.CSSProperties = {
  minWidth: 0, border, borderRadius: 10, background: 'transparent', color: 'inherit',
  textAlign: 'left', fontFamily: 'inherit', overflowWrap: 'anywhere', overflow: 'hidden',
}

function FileRow({ item, file }: { item: FileReference; file: Attachment }) {
  const t = useLensT()
  const name = item.path.split(/[/\\]/).pop()!
  const extension = name.includes('.') ? name.split('.').pop()?.toUpperCase() : undefined
  const detail = item.description || (item.title ? name : '')
  const download = file.url?.startsWith('http:') || file.url?.startsWith('https:')
  return (
    <div style={{ ...tile, display: 'flex', gap: 10, alignItems: 'center', padding: 10 }}>
      {extension && <span style={{ ...typography.badge, color: muted }}>{extension}</span>}
      <div style={{ flex: 1, minWidth: 0 }} title={item.path}>
        <div style={typography.tab}>{item.title || name}</div>
        {detail && (
          <div style={{
            ...typography.caption, color: muted, whiteSpace: 'nowrap',
            overflow: 'hidden', textOverflow: 'ellipsis',
          }}>{detail}</div>
        )}
      </div>
      {file.open && (
        <button className="lens-btn lens-btn-ghost" type="button" onClick={file.open} style={{
          ...typography.tab, fontFamily: 'inherit', color: accent, background: 'none',
          padding: '2px 6px', borderRadius: 6, border: 0, cursor: 'pointer',
        }}>{t('file.preview')}</button>
      )}
      {download && (
        <a className="lens-btn" style={{ ...typography.tab, color: accent }} href={file.url} download={name}>
          {t('file.download')}
        </a>
      )}
    </div>
  )
}

function GalleryItem({ item }: { item: FileReference }) {
  const resolve = useContext(AttachmentContext)
  const file = resolve(item.path)
  const [failed, setFailed] = useState<string>()
  const [hover, setHover] = useState(false)
  const labelStyle: React.CSSProperties = {
    display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
  }
  const title = item.title || item.path.split(/[/\\]/).pop()
  const caption = (
    <span style={{ display: 'block', padding: '8px 10px' }}>
      <span style={{ ...typography.tab, ...labelStyle }}>{title}</span>
      {item.description && (
        <span style={{ ...typography.caption, ...labelStyle, color: muted }}>{item.description}</span>
      )}
    </span>
  )
  if (file.image) return <div title={item.path} style={tile}>{file.image}{caption}</div>
  if (!file.url || failed === file.url) return <FileRow item={item} file={file} />
  return (
    <button
      className="lens-card-interactive"
      type="button" title={item.path} onClick={file.open}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{
        ...tile, display: 'flex', flexDirection: 'column', padding: 0, cursor: 'zoom-in',
        border: hover ? '1px solid ' + accent : border,
      }}
    >
      <span style={{ display: 'block', position: 'relative', background: '#ffffff' }}>
        <img src={file.url} loading="lazy" alt="" onError={() => setFailed(file.url)}
          style={{ width: '100%', display: 'block', aspectRatio: '16/9', objectFit: 'cover', objectPosition: 'top' }} />
        {hover && (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"
            style={{ position: 'absolute', top: 8, right: 8, width: 20, padding: 4, borderRadius: 6, background: '#0009' }}>
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15l6 6M6 10h8M10 6v8" />
          </svg>
        )}
      </span>
      {caption}
    </button>
  )
}

export function LensImageGallery({ node }: ComponentRenderProps) {
  return (
    <div style={{
      display: 'grid', gap: 10,
      gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, max(190px, (100% - 20px) / 3)), 1fr))',
    }}>
      {fileReferences(node).map(item => <GalleryItem key={item.path} item={item} />)}
    </div>
  )
}

export function LensFile({ node }: ComponentRenderProps) {
  const [item] = fileReferences(node)
  const resolve = useContext(AttachmentContext)
  return <FileRow item={item} file={resolve(item.path)} />
}
