import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { CartesianChart, MultiSeriesChart, serializeChartCsv, type ChartSeriesItem } from './cartesian.js'
import { extractActionEvent, getByJsonPointer, isBinding, isRecord } from '../shared/schema.js'
import { collectHiddenPaths, evaluateDynamicBoolean } from '../shared/functions.js'
import { LensFile, LensImageGallery } from './attachments.js'
import { typography } from './typography.js'
import type { SurfaceStore } from '../shared/reducer.js'
import type { A2UIComponentNode } from '../shared/types.js'
import { useLensT } from './locale.js'
import { submissionErrors } from './validation.js'
import {
  CHART_PALETTE_VARS,
  csvEscapeCell,
  cssVar,
  isSignedDeltaString,
  parseNumericValue,
  splitNumberUnit,
  toneColors,
} from './theme.js'
import { InlineRichText } from './richtext.js'
import { getSurfaceDraft, updateSurfaceDraft } from './draft-store.js'
import {
  FullscreenModal,
  LensCallout,
  LensKeyValue,
  LensProgress,
  LensQuiz,
  LensSteps,
  Sparkline,
  type KeyValueItem,
  type StepItem,
} from './data-components.js'

export interface FormSource {
  read(): Record<string, unknown>
  subscribe(listener: () => void): () => void
}

export interface ComponentRenderProps {
  node: A2UIComponentNode
  store: SurfaceStore
  interactionLocked: boolean
  renderChild: (id: string) => React.ReactNode
  form?: FormSource
  onTriggerAction: (node: A2UIComponentNode, data: Record<string, unknown>) => void
}

/** Reads a property from either native flat A2UI v1.0 node fields or legacy `node.props`. */
export function nodeProp<T = unknown>(node: A2UIComponentNode, key: string): T | undefined {
  if (key in node && node[key] !== undefined) return node[key] as T
  if (isRecord(node.props) && key in node.props && node.props[key] !== undefined) {
    return node.props[key] as T
  }
  return undefined
}

function useResolvedProp<T>(store: SurfaceStore, value: unknown, fallback: T): T {
  const path = isBinding(value) ? value['@path'] : null
  const bound = useSyncExternalStore(
    (cb) => (path ? store.subscribePath(path, cb) : () => {}),
    () => (path ? store.getPathValue(path) : undefined),
    () => (path ? store.getPathValue(path) : undefined),
  )
  if (path) return (bound as T) ?? fallback
  return (value as T) ?? fallback
}

export function useNodeVisible(node: A2UIComponentNode, store: SurfaceStore): boolean {
  const condition = node['@when'] ?? node.when
  const dataModel = useSyncExternalStore(
    (cb) => (condition !== undefined ? store.subscribePath('/', cb) : () => {}),
    () => store.getSnapshot().dataModel,
    () => store.getSnapshot().dataModel,
  )
  if (condition === undefined) return true
  return evaluateDynamicBoolean(condition, dataModel)
}

export const LensCard: React.FC<ComponentRenderProps> = ({ node, renderChild }) => {
  const title = nodeProp<string>(node, 'title')
  const subtitle = nodeProp<string>(node, 'subtitle')
  const childIds = Array.isArray(node.children)
    ? node.children
    : typeof node.child === 'string'
      ? [node.child]
      : []
  return (
    <section
      style={{
        background: cssVar.bg,
        border: `1px solid ${cssVar.border}`,
        borderRadius: 12,
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        minWidth: 0,
      }}
    >
      {(title || subtitle) && (
        <div>
          {title && <div style={{ ...typography.title, color: cssVar.text }}>{title}</div>}
          {subtitle && <div style={{ ...typography.caption, color: cssVar.muted, marginTop: 4 }}>{subtitle}</div>}
        </div>
      )}
      {childIds.map((id) => (
        <React.Fragment key={id}>{renderChild(id)}</React.Fragment>
      ))}
    </section>
  )
}

export const LensStack: React.FC<ComponentRenderProps> = ({ node, renderChild }) => {
  const isRow = node.component === 'Row' || nodeProp(node, 'direction') === 'row' || nodeProp(node, 'direction') === 'horizontal'
  const gap = typeof nodeProp(node, 'gap') === 'number' ? (nodeProp(node, 'gap') as number) : isRow ? 12 : 12
  const wrap = nodeProp(node, 'wrap') || isRow ? 'wrap' : 'nowrap'
  const childIds = Array.isArray(node.children) ? node.children : []
  return (
    <div style={{ display: 'flex', flexDirection: isRow ? 'row' : 'column', gap, flexWrap: wrap, minWidth: 0 }}>
      {childIds.map((id) => (
        <React.Fragment key={id}>{renderChild(id)}</React.Fragment>
      ))}
    </div>
  )
}

export const LensTabs: React.FC<ComponentRenderProps> = ({ node, store, renderChild }) => {
  const t = useLensT()
  const surfaceId = store.getSnapshot().surfaceId
  const nativeTabs = Array.isArray(node.tabs) ? node.tabs : undefined
  const labels = nativeTabs
    ? nativeTabs.map(tab => String(tab.title ?? ''))
    : (nodeProp<string[]>(node, 'labels') ?? [])
  const children = nativeTabs
    ? nativeTabs.map(tab => tab.child)
    : Array.isArray(node.children)
      ? node.children
      : []
  const savedIdx = getSurfaceDraft(surfaceId)?.tabs?.[node.id]
  const [active, setActive] = useState(
    typeof savedIdx === 'number' && savedIdx >= 0 && savedIdx < children.length ? savedIdx : 0,
  )
  const selectTab = (idx: number) => {
    setActive(idx)
    updateSurfaceDraft(surfaceId, cur => ({
      ...cur,
      tabs: { ...(cur.tabs ?? {}), [node.id]: idx },
    }))
  }
  return (
    <div>
      <div style={{ display: 'flex', overflowX: 'auto', whiteSpace: 'nowrap', gap: 6, borderBottom: `1px solid ${cssVar.border}`, marginBottom: 10 }}>
        {children.map((id, idx) => (
          <button
            key={id}
            type="button"
            onClick={() => selectTab(idx)}
            style={{
              padding: '6px 10px',
              border: 'none',
              borderBottom: idx === active ? `2px solid ${cssVar.accent}` : '2px solid transparent',
              background: 'transparent',
              color: idx === active ? cssVar.accent : cssVar.muted,
              fontFamily: 'inherit',
              fontWeight: idx === active ? typography.activeTabWeight : typography.tab.fontWeight,
              fontSize: typography.tab.fontSize,
              cursor: 'pointer',
            }}
          >
            {labels[idx] ?? t('tabs.defaultLabel', { index: idx + 1 })}
          </button>
        ))}
      </div>
      {children[active] ? renderChild(children[active]) : null}
    </div>
  )
}

export const LensDivider: React.FC<ComponentRenderProps> = ({ node }) => {
  const vertical = nodeProp(node, 'axis') === 'vertical'
  return (
    <div
      style={
        vertical
          ? { width: 1, background: cssVar.border, alignSelf: 'stretch', minHeight: 16 }
          : { height: 1, background: cssVar.border, width: '100%' }
      }
    />
  )
}

export const plainTextStyle: React.CSSProperties = {
  ...typography.body,
  fontFamily: 'inherit',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
}

export const LensText: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const text = useResolvedProp<string>(store, nodeProp(node, 'text'), '')
  const variant = nodeProp<string>(node, 'variant') ?? 'body'
  const styles: Record<string, React.CSSProperties> = {
    h1: { ...typography.title, color: cssVar.text },
    h2: { ...typography.subtitle, color: cssVar.text },
    h3: { ...typography.subtitle, fontSize: 13.5, color: cssVar.text },
    body: { color: cssVar.text },
    caption: { ...typography.caption, color: cssVar.muted },
    muted: { ...typography.caption, color: cssVar.muted },
  }
  const hasMarkup = /[`*=~\[]/.test(String(text ?? ''))
  return (
    <div style={{ ...plainTextStyle, ...(styles[variant] ?? styles.body) }}>
      {hasMarkup ? <InlineRichText text={String(text ?? '')} /> : String(text ?? '')}
    </div>
  )
}

export const LensBadge: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const label = useResolvedProp<string>(store, nodeProp(node, 'label'), '')
  const tone = nodeProp<string>(node, 'tone') ?? 'neutral'
  const colors = toneColors(tone)
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 999,
        ...typography.badge,
        background: colors.bg,
        color: colors.text,
      }}
    >
      {label}
    </span>
  )
}

export const LensStat: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const label = useResolvedProp<string>(store, nodeProp(node, 'label'), '')
  const value = useResolvedProp<string | number>(store, nodeProp(node, 'value'), '—')
  const delta = useResolvedProp<string | undefined>(store, nodeProp(node, 'delta'), undefined)
  const spark = nodeProp<number[]>(node, 'spark')
  const isHero = nodeProp<string>(node, 'size') === 'hero'
  const tone = nodeProp<string>(node, 'tone')
  const signedDelta = isSignedDeltaString(delta)
  const deltaColor = signedDelta === 'pos'
    ? cssVar.badgeSuccessText
    : signedDelta === 'neg'
      ? cssVar.badgeDangerText
      : cssVar.accent
  const parts = splitNumberUnit(value)
  const numberColor = tone && tone !== 'neutral' ? toneColors(tone).text : cssVar.text
  const sparkColor =
    tone === 'success' || signedDelta === 'pos'
      ? cssVar.badgeSuccessText
      : tone === 'danger' || signedDelta === 'neg'
        ? cssVar.badgeDangerText
        : cssVar.accent

  return (
    <div
      data-lens-stat={isHero ? 'hero' : 'standard'}
      style={{
        background: cssVar.bg,
        border: `1px solid ${cssVar.border}`,
        borderRadius: 10,
        padding: isHero ? '14px 18px' : '12px 14px',
        minWidth: 0,
        overflowWrap: 'anywhere',
        flex: '1 1 140px',
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
      }}
    >
      <div style={{ fontSize: 12, color: cssVar.muted }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div
          style={{
            ...(isHero ? typography.hero : { fontSize: 22, fontWeight: 700, lineHeight: 1.2 }),
            color: numberColor,
            ...typography.tabular,
          }}
        >
          {parts.prefix && (
            <span style={{ fontSize: '0.68em', fontWeight: 500, color: cssVar.muted, marginRight: 1 }}>
              {parts.prefix}
            </span>
          )}
          <span>{parts.number}</span>
          {parts.suffix && (
            <span style={{ fontSize: '0.65em', fontWeight: 500, color: cssVar.muted, marginLeft: 1 }}>
              {parts.suffix}
            </span>
          )}
        </div>
        {Array.isArray(spark) && spark.length >= 2 && (
          <Sparkline values={spark} color={sparkColor} width={isHero ? 104 : 76} height={isHero ? 26 : 20} />
        )}
      </div>
      {delta && (
        <div style={{ fontSize: 12, fontWeight: 500, color: deltaColor, ...typography.tabular }}>
          {delta}
        </div>
      )}
    </div>
  )
}

interface TableColumnDef {
  key: string
  label: string
  type?: 'text' | 'num' | 'delta' | 'bar' | 'ring' | 'spark' | 'badge'
  align?: 'start' | 'end' | 'left' | 'right'
}

export const LensTable: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const t = useLensT()
  const surfaceId = store.getSnapshot().surfaceId
  const columns = nodeProp<TableColumnDef[]>(node, 'columns') ?? []
  const rawRows = useResolvedProp<Array<Record<string, unknown>>>(store, nodeProp(node, 'rows'), [])
  const details = nodeProp<Array<string | Record<string, unknown> | null>>(node, 'details')
  const showFilter = Boolean(nodeProp(node, 'filterable')) || rawRows.length > 8
  const showTotal = Boolean(nodeProp(node, 'total'))
  const wrapText = Boolean(nodeProp(node, 'wrap'))
  const title = nodeProp<string>(node, 'title')

  const savedFilter = getSurfaceDraft(surfaceId)?.tableFilters?.[node.id] ?? ''
  const [filterText, setFilterText] = useState(savedFilter)
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [asc, setAsc] = useState(true)
  const [expandedRow, setExpandedRow] = useState<number | null>(null)
  const [copied, setCopied] = useState<'csv' | 'md' | null>(null)
  const [fullscreen, setFullscreen] = useState(false)

  const handleFilterChange = (val: string) => {
    setFilterText(val)
    updateSurfaceDraft(surfaceId, cur => ({
      ...cur,
      tableFilters: { ...(cur.tableFilters ?? {}), [node.id]: val },
    }))
  }

  const numericCols = useMemo(() => {
    const set = new Set<string>()
    for (const col of columns) {
      if (col.type === 'num' || col.type === 'delta' || col.align === 'end' || col.align === 'right') {
        set.add(col.key)
        continue
      }
      if (!rawRows.length) continue
      const nonEmpty = rawRows.map(r => r[col.key]).filter(v => v !== null && v !== undefined && String(v).trim() !== '')
      if (nonEmpty.length && nonEmpty.every(v => parseNumericValue(v) !== null)) set.add(col.key)
    }
    return set
  }, [columns, rawRows])

  const filteredRows = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return rawRows.map((row, origIdx) => ({ row, origIdx }))
    return rawRows
      .map((row, origIdx) => ({ row, origIdx }))
      .filter(({ row }) => columns.some(col => String(row[col.key] ?? '').toLowerCase().includes(q)))
  }, [rawRows, columns, filterText])

  const sortedRows = useMemo(() => {
    if (!sortKey) return filteredRows
    return [...filteredRows].sort((a, b) => {
      const av = a.row[sortKey]
      const bv = b.row[sortKey]
      const an = parseNumericValue(av)
      const bn = parseNumericValue(bv)
      if (an !== null && bn !== null) return asc ? an - bn : bn - an
      return asc
        ? String(av ?? '').localeCompare(String(bv ?? ''))
        : String(bv ?? '').localeCompare(String(av ?? ''))
    })
  }, [filteredRows, sortKey, asc])

  const totals = useMemo(() => {
    if (!showTotal || !sortedRows.length) return null
    const sums: Record<string, string> = {}
    let hasAny = false
    for (const col of columns) {
      if (col.type === 'delta' || col.type === 'spark' || col.type === 'badge') continue
      if (!numericCols.has(col.key)) continue
      const values = sortedRows.map(({ row }) => parseNumericValue(row[col.key]))
      if (values.every(v => v === null)) continue
      const sum = values.reduce<number>((acc, v) => acc + (v ?? 0), 0)
      sums[col.key] = Number(sum.toFixed(2)).toLocaleString()
      hasAny = true
    }
    return hasAny ? sums : null
  }, [showTotal, sortedRows, columns, numericCols])

  const buildCsv = () => {
    const header = columns.map(c => csvEscapeCell(c.label)).join(',')
    const body = rawRows.map(r => columns.map(c => csvEscapeCell(r[c.key])).join(',')).join('\n')
    return `${header}\n${body}`
  }

  const buildMarkdown = () => {
    const escape = (v: unknown) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
    const header = `| ${columns.map(c => escape(c.label)).join(' | ')} |`
    const sep = `| ${columns.map(c => (numericCols.has(c.key) ? '---:' : '---')).join(' | ')} |`
    const body = rawRows.map(r => `| ${columns.map(c => escape(r[c.key])).join(' | ')} |`).join('\n')
    return [header, sep, body].join('\n')
  }

  const copyText = (kind: 'csv' | 'md', content: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(content).then(() => {
        setCopied(kind)
        setTimeout(() => setCopied(null), 1500)
      })
    }
  }

  const renderCell = (col: TableColumnDef, raw: unknown) => {
    if (col.type === 'bar') {
      const pct = Math.max(0, Math.min(100, parseNumericValue(raw) ?? 0))
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 80 }}>
          <div style={{ flex: 1, height: 6, borderRadius: 999, background: cssVar.well, overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: cssVar.accent, borderRadius: 999 }} />
          </div>
          <span style={{ fontSize: 12, color: cssVar.muted, ...typography.tabular }}>{String(raw ?? '')}</span>
        </div>
      )
    }
    if (col.type === 'ring') {
      const pct = Math.max(0, Math.min(100, parseNumericValue(raw) ?? 0))
      const r = 8
      const c = 2 * Math.PI * r
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, ...typography.tabular }}>
          <svg width={22} height={22} viewBox="0 0 22 22">
            <circle cx={11} cy={11} r={r} fill="none" stroke={cssVar.well} strokeWidth={2.5} />
            <circle cx={11} cy={11} r={r} fill="none" stroke={cssVar.accent} strokeWidth={2.5}
              strokeDasharray={c} strokeDashoffset={c - (pct / 100) * c} transform="rotate(-90 11 11)" />
          </svg>
          <span>{String(raw ?? '')}</span>
        </span>
      )
    }
    if (col.type === 'spark') {
      const values = Array.isArray(raw)
        ? raw.map(Number).filter(Number.isFinite)
        : String(raw ?? '').split(',').map(Number).filter(Number.isFinite)
      return <Sparkline values={values} width={64} height={18} />
    }
    if (col.type === 'badge') {
      const colors = toneColors('neutral')
      return (
        <span style={{ display: 'inline-block', padding: '1px 7px', borderRadius: 999, fontSize: 11.5, background: colors.bg, color: colors.text }}>
          {String(raw ?? '')}
        </span>
      )
    }
    const text = String(raw ?? '')
    const signed = col.type === 'delta' ? isSignedDeltaString(text) : isSignedDeltaString(text)
    if (signed && (col.type === 'delta' || /%$/.test(text.trim()))) {
      return (
        <span style={{ color: signed === 'pos' ? cssVar.badgeSuccessText : cssVar.badgeDangerText, fontWeight: 500, ...typography.tabular }}>
          {text}
        </span>
      )
    }
    if (/[`*=~\[]/.test(text)) return <InlineRichText text={text} />
    return text
  }

  const canFullscreen = columns.length > 3 || rawRows.length > 6

  const tableElement = (
    <div style={{ overflowX: 'auto', border: `1px solid ${cssVar.border}`, borderRadius: 10 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', ...typography.table, ...typography.tabular }}>
        <thead>
          <tr>
            {Array.isArray(details) && <th style={{ width: 24, borderBottom: `1px solid ${cssVar.border}`, background: cssVar.bgMuted }} />}
            {columns.map((col) => {
              const isSorted = sortKey === col.key
              const alignRight = numericCols.has(col.key)
              return (
                <th
                  key={col.key}
                  onClick={() => {
                    if (isSorted) setAsc(!asc)
                    else {
                      setSortKey(col.key)
                      setAsc(true)
                    }
                  }}
                  style={{
                    textAlign: alignRight ? 'right' : 'left',
                    padding: '8px 10px',
                    borderBottom: `1px solid ${cssVar.border}`,
                    background: cssVar.bgMuted,
                    color: isSorted ? cssVar.accent : cssVar.text,
                    fontWeight: 600,
                    cursor: 'pointer',
                    userSelect: 'none',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {col.label} {isSorted ? (asc ? '▲' : '▼') : ''}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map(({ row, origIdx }, idx) => {
            const detail = Array.isArray(details) ? details[origIdx] : undefined
            const hasDetail = detail !== undefined && detail !== null
            const isExpanded = expandedRow === origIdx
            return (
              <React.Fragment key={origIdx}>
                <tr
                  style={{
                    borderBottom: idx < sortedRows.length - 1 || totals || isExpanded ? `1px solid ${cssVar.border}` : 'none',
                  }}
                >
                  {Array.isArray(details) && (
                    <td style={{ padding: '6px 4px', textAlign: 'center' }}>
                      {hasDetail && (
                        <button
                          type="button"
                          onClick={() => setExpandedRow(isExpanded ? null : origIdx)}
                          aria-expanded={isExpanded}
                          style={{ border: 'none', background: 'none', color: cssVar.muted, cursor: 'pointer', fontSize: 11 }}
                        >
                          {isExpanded ? '▾' : '▸'}
                        </button>
                      )}
                    </td>
                  )}
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      style={{
                        padding: '8px 10px',
                        color: cssVar.text,
                        textAlign: numericCols.has(col.key) ? 'right' : 'left',
                        whiteSpace: wrapText && !numericCols.has(col.key) ? 'pre-wrap' : 'nowrap',
                        overflowWrap: wrapText ? 'anywhere' : undefined,
                      }}
                    >
                      {renderCell(col, row[col.key])}
                    </td>
                  ))}
                </tr>
                {isExpanded && hasDetail && (
                  <tr style={{ background: cssVar.well, borderBottom: idx < sortedRows.length - 1 || totals ? `1px solid ${cssVar.border}` : 'none' }}>
                    <td colSpan={columns.length + 1} style={{ padding: '8px 12px', ...typography.caption, color: cssVar.muted }}>
                      <InlineRichText text={typeof detail === 'string' ? detail : JSON.stringify(detail)} />
                    </td>
                  </tr>
                )}
              </React.Fragment>
            )
          })}
          {totals && (
            <tr style={{ background: cssVar.bgMuted, fontWeight: 600 }}>
              {Array.isArray(details) && <td />}
              {columns.map((col, ci) => (
                <td key={col.key} style={{ padding: '8px 10px', textAlign: numericCols.has(col.key) ? 'right' : 'left', color: cssVar.text }}>
                  {totals[col.key] ?? (ci === 0 ? t('table.total') : '')}
                </td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {(showFilter || canFullscreen) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {showFilter ? (
            <input
              type="search"
              value={filterText}
              onChange={e => handleFilterChange(e.target.value)}
              placeholder={t('table.filterPlaceholder')}
              style={{
                flex: '1 1 180px', maxWidth: 280, padding: '5px 10px',
                borderRadius: 8, border: `1px solid ${cssVar.border}`,
                background: cssVar.well, color: cssVar.text, fontSize: 12.5,
              }}
            />
          ) : <span />}
          {canFullscreen && (
            <button type="button" onClick={() => setFullscreen(true)} style={ghostBtnStyle}>
              {t('table.fullscreen')}
            </button>
          )}
        </div>
      )}
      {tableElement}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => copyText('md', buildMarkdown())} style={ghostBtnStyle}>
          {copied === 'md' ? t('table.copied') : t('table.copyMd')}
        </button>
        <button type="button" onClick={() => copyText('csv', buildCsv())} style={ghostBtnStyle}>
          {copied === 'csv' ? t('table.copied') : t('table.copyCsv')}
        </button>
        <button type="button" onClick={() => downloadBlob(`${node.id}.csv`, buildCsv(), 'text/csv;charset=utf-8')} style={ghostBtnStyle}>
          {t('table.exportCsv')}
        </button>
        <button
          type="button"
          onClick={() => downloadBlob(`${node.id}.json`, JSON.stringify(rawRows, null, 2), 'application/json')}
          style={ghostBtnStyle}
        >
          {t('table.exportJson')}
        </button>
      </div>
      <FullscreenModal title={title} open={fullscreen} onClose={() => setFullscreen(false)}>
        {tableElement}
      </FullscreenModal>
    </div>
  )
}

export const LensChart: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const t = useLensT()
  const rawKind = nodeProp<string>(node, 'kind') ?? 'bar'
  const kind = (rawKind === 'pie' || rawKind === 'donut' || rawKind === 'hbar' || rawKind === 'line' || rawKind === 'area' ? rawKind : 'bar')
  const categories = nodeProp<string[]>(node, 'categories')
  const series = nodeProp<ChartSeriesItem[]>(node, 'series')
  const stacked = Boolean(nodeProp(node, 'stacked'))
  const unit = nodeProp<string>(node, 'unit')
  const unitRight = nodeProp<string>(node, 'unitRight')
  const title = nodeProp<string>(node, 'title')
  const data = useResolvedProp<Array<{ label: string; value: number }>>(store, nodeProp(node, 'data'), [])
  const [hovered, setHovered] = useState<number | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [copied, setCopied] = useState(false)
  const palette = CHART_PALETTE_VARS

  const isMulti = Array.isArray(categories) && Array.isArray(series) && series.length > 0
  if (!isMulti && data.length === 0) {
    return <div style={{ fontSize: 12, color: cssVar.muted }}>{t('chart.empty')}</div>
  }

  const copyCsv = () => {
    const csv = isMulti
      ? serializeChartCsv(categories, series)
      : serializeChartCsv(
          data.map(d => d.label),
          [{ label: 'value', values: data.map(d => d.value) }],
        )
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(csv).then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      })
    }
  }

  const chartBody = isMulti && kind !== 'pie' && kind !== 'donut' ? (
    <MultiSeriesChart
      categories={categories}
      series={series}
      kind={kind}
      stacked={stacked}
      unit={unit}
      unitRight={unitRight}
      colors={cssVar}
      palette={palette}
    />
  ) : kind === 'pie' || kind === 'donut' ? (
    (() => {
      const slices = isMulti
        ? categories.map((label, i) => ({ label, value: Number(series[0].values[i] ?? 0) }))
        : data
      const total = slices.reduce((acc, d) => acc + Math.max(0, d.value), 0) || 1
      let offset = 0
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
          <svg width={152} height={152} viewBox="0 0 100 100">
            {slices.map((d, i) => {
              const frac = Math.max(0, d.value) / total
              const dash = frac * 100
              const el = (
                <circle
                  key={`${d.label}-${i}`}
                  r={kind === 'donut' ? 30 : 25}
                  cx={50}
                  cy={50}
                  fill="transparent"
                  stroke={palette[i % palette.length]}
                  strokeWidth={kind === 'donut' ? (hovered === i ? 20 : 16) : hovered === i ? 28 : 24}
                  strokeDasharray={`${dash} ${100 - dash}`}
                  strokeDashoffset={-offset}
                  pathLength={100}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                >
                  <title>{`${d.label}: ${d.value} (${Math.round(frac * 100)}%)`}</title>
                </circle>
              )
              offset += dash
              return el
            })}
          </svg>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, color: cssVar.text, ...typography.tabular }}>
            {slices.map((d, i) => {
              const pct = Math.round((Math.max(0, d.value) / total) * 100)
              return (
                <div key={`${d.label}-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: palette[i % palette.length] }} />
                  <span>
                    {d.label}: <strong>{d.value}{unit ? ` ${unit}` : ''}</strong>{' '}
                    <span style={{ color: cssVar.muted }}>({pct}%)</span>
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )
    })()
  ) : kind === 'hbar' || kind === 'area' ? (
    <MultiSeriesChart
      categories={data.map(d => d.label)}
      series={[{ label: title ?? 'Value', values: data.map(d => d.value) }]}
      kind={kind}
      unit={unit}
      colors={cssVar}
      palette={palette}
    />
  ) : (
    <CartesianChart data={data} kind={kind} palette={palette} colors={cssVar} />
  )

  return (
    <div style={{ minWidth: 0, width: '100%', display: 'flex', flexDirection: 'column', gap: 6 }}>
      {chartBody}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
        <button type="button" onClick={copyCsv} style={ghostBtnStyle}>
          {copied ? t('table.copied') : t('table.copyCsv')}
        </button>
        {kind !== 'pie' && kind !== 'donut' && (
          <button type="button" onClick={() => setFullscreen(true)} style={ghostBtnStyle}>
            {t('table.fullscreen')}
          </button>
        )}
      </div>
      <FullscreenModal title={title} open={fullscreen} onClose={() => setFullscreen(false)}>
        {chartBody}
      </FullscreenModal>
    </div>
  )
}

export const LensButton: React.FC<ComponentRenderProps> = ({
  node, store, form, interactionLocked, onTriggerAction,
}) => {
  const t = useLensT()
  const [errors, setErrors] = useState<string[]>([])
  const childLabelNode = typeof node.child === 'string' ? store.getSnapshot().components.get(node.child) : undefined
  const label =
    nodeProp<string>(node, 'label') ??
    (childLabelNode ? String(nodeProp(childLabelNode, 'text') ?? '') : undefined) ??
    node.action?.label ??
    t('button.defaultLabel')
  const variant = nodeProp<string>(node, 'variant')
  const isPrimary = variant !== 'secondary' && variant !== 'default' && variant !== 'borderless'
  const isBorderless = variant === 'borderless'
  const hasAction = Boolean(extractActionEvent(node.action))
  const disabled = interactionLocked || !hasAction

  useEffect(() => {
    if (!errors.length) return
    const clear = () => setErrors([])
    return form ? form.subscribe(clear) : store.subscribePath('', clear)
  }, [errors, form, store])

  function trigger() {
    if (disabled) return
    const data = form ? form.read() : store.getSnapshot().dataModel
    const checks = node['@checks']
    if (checks?.length) {
      const hiddenPaths = collectHiddenPaths(store.getSnapshot(), data)
      const failures = submissionErrors(checks, data, t('surface.invalid'), hiddenPaths)
      if (failures.length) {
        setErrors(failures)
        return
      }
    }
    onTriggerAction(node, data)
  }

  return (
    <>
      {errors.length > 0 && (
        <div role="alert" style={{ color: cssVar.badgeDangerText, fontSize: 13 }}>
          {errors.map(message => <div key={message}>{message}</div>)}
        </div>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={trigger}
        style={{
          padding: isBorderless ? '6px 10px' : '8px 16px',
          borderRadius: 8,
          border: isPrimary || isBorderless ? 'none' : `1px solid ${cssVar.border}`,
          background: isPrimary ? cssVar.accent : isBorderless ? 'transparent' : cssVar.well,
          color: isPrimary ? cssVar.accentText : isBorderless ? cssVar.accent : cssVar.text,
          opacity: disabled ? 0.5 : 1,
          cursor: disabled ? 'not-allowed' : 'pointer',
          fontSize: 13.5,
          fontWeight: 500,
        }}
      >
        {label}
      </button>
    </>
  )
}

export const LensSelect: React.FC<ComponentRenderProps> = ({ node, store, interactionLocked }) => {
  const path = isBinding(nodeProp(node, 'value')) ? (nodeProp(node, 'value') as { '@path': string })['@path'] : `/inputs/${node.id}`
  const value = useResolvedProp<string>(store, { '@path': path }, '')
  const options = nodeProp<Array<{ label: string; value: string }>>(node, 'options') ?? []
  const label = nodeProp<string>(node, 'label')
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13 }}>
      {label && <span style={{ color: cssVar.text, fontWeight: 500 }}>{label}</span>}
      <select
        disabled={interactionLocked}
        value={value}
        onChange={(e) => store.setLocalData(path, e.target.value)}
        style={{
          width: '100%',
          boxSizing: 'border-box',
          padding: '8px 12px',
          borderRadius: 10,
          border: `1px solid ${cssVar.border}`,
          background: cssVar.well,
          color: cssVar.text,
          fontSize: 13.5,
        }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export const LensChoicePicker: React.FC<ComponentRenderProps> = ({ node, store, interactionLocked }) => {
  const valueProp = nodeProp(node, 'value')
  const path = isBinding(valueProp) ? valueProp['@path'] : `/inputs/${node.id}`
  const raw = useResolvedProp<string[] | string>(store, { '@path': path }, [])
  const selected = Array.isArray(raw) ? raw : raw ? [String(raw)] : []
  const options = nodeProp<Array<{ label: string; value: string }>>(node, 'options') ?? []
  const label = nodeProp<string>(node, 'label')
  const multiple = nodeProp<string>(node, 'variant') === 'multipleSelection'
  const chips = nodeProp<string>(node, 'displayStyle') === 'chips'
  const toggle = (val: string) => {
    if (interactionLocked) return
    const next = multiple
      ? selected.includes(val) ? selected.filter(v => v !== val) : [...selected, val]
      : [val]
    store.setLocalData(path, next)
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
      {label && <span style={{ color: cssVar.text, fontWeight: 500 }}>{label}</span>}
      <div style={{ display: 'flex', flexDirection: chips ? 'row' : 'column', flexWrap: chips ? 'wrap' : 'nowrap', gap: 6 }}>
        {options.map(opt => {
          const on = selected.includes(opt.value)
          return (
            <button
              key={opt.value}
              type="button"
              disabled={interactionLocked}
              onClick={() => toggle(opt.value)}
              aria-pressed={on}
              style={{
                textAlign: 'left',
                padding: chips ? '6px 12px' : '9px 12px',
                borderRadius: 10,
                border: `1px solid ${on ? cssVar.accent : 'transparent'}`,
                background: on ? cssVar.badgeInfoBg : cssVar.well,
                color: on ? cssVar.accent : cssVar.text,
                fontWeight: on ? 600 : 400,
                cursor: interactionLocked ? 'not-allowed' : 'pointer',
                fontSize: 13,
              }}
            >
              {opt.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export const LensCheckBox: React.FC<ComponentRenderProps> = ({ node, store, interactionLocked }) => {
  const valueProp = nodeProp(node, 'value')
  const path = isBinding(valueProp) ? valueProp['@path'] : `/checks/${node.id}`
  const checked = Boolean(useResolvedProp<boolean>(store, { '@path': path }, false))
  const label = nodeProp<string>(node, 'label') ?? ''
  return (
    <label
      style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '8px 12px', borderRadius: 10,
        background: checked ? cssVar.badgeInfoBg : cssVar.well,
        border: `1px solid ${checked ? cssVar.accent : 'transparent'}`,
        fontSize: 13.5, cursor: interactionLocked ? 'not-allowed' : 'pointer',
      }}
    >
      <input
        type="checkbox"
        disabled={interactionLocked}
        checked={checked}
        onChange={e => store.setLocalData(path, e.target.checked)}
      />
      <span style={{ color: cssVar.text }}>{label}</span>
    </label>
  )
}

export const LensCheckList: React.FC<ComponentRenderProps> = ({ node, store, interactionLocked }) => {
  const itemsProp = nodeProp(node, 'items')
  const path = isBinding(itemsProp) ? itemsProp['@path'] : `/checklists/${node.id}`
  const items = useResolvedProp<Array<{ id: string; label: string; checked: boolean }>>(store, { '@path': path }, [])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {items.map((item, idx) => (
        <label
          key={item.id ?? idx}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '6px 10px', borderRadius: 8,
            background: cssVar.well, fontSize: 13,
          }}
        >
          <input
            type="checkbox"
            disabled={interactionLocked}
            checked={Boolean(item.checked)}
            onChange={(e) => {
              const next = items.map((it, i) => (i === idx ? { ...it, checked: e.target.checked } : it))
              store.setLocalData(path, next)
            }}
          />
          <span style={{ textDecoration: item.checked ? 'line-through' : 'none', color: item.checked ? cssVar.muted : cssVar.text }}>
            {item.label}
          </span>
        </label>
      ))}
    </div>
  )
}

export const LensSlider: React.FC<ComponentRenderProps> = ({ node, store, interactionLocked }) => {
  const valueProp = nodeProp(node, 'value')
  const path = isBinding(valueProp) ? valueProp['@path'] : `/sliders/${node.id}`
  const min = typeof nodeProp(node, 'min') === 'number' ? (nodeProp(node, 'min') as number) : 0
  const max = typeof nodeProp(node, 'max') === 'number' ? (nodeProp(node, 'max') as number) : 100
  const steps = typeof nodeProp(node, 'steps') === 'number' ? (nodeProp(node, 'steps') as number) : undefined
  const step = typeof nodeProp(node, 'step') === 'number'
    ? (nodeProp(node, 'step') as number)
    : steps && steps > 0 ? (max - min) / steps : 1
  const label = nodeProp<string>(node, 'label')
  const value = useResolvedProp<number>(store, { '@path': path }, min)
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ color: cssVar.muted }}>{label}</span>
        <strong style={typography.tabular}>{value}</strong>
      </div>
      <input
        type="range"
        disabled={interactionLocked}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => store.setLocalData(path, Number(e.target.value))}
      />
    </label>
  )
}

export const LensTextField: React.FC<ComponentRenderProps> = ({ node, store, interactionLocked }) => {
  const valueProp = nodeProp(node, 'value')
  const path = isBinding(valueProp) ? valueProp['@path'] : `/fields/${node.id}`
  const value = useResolvedProp<string>(store, { '@path': path }, '')
  const label = nodeProp<string>(node, 'label')
  const placeholder = nodeProp<string>(node, 'placeholder')
  const variant = nodeProp<string>(node, 'variant')
  const inputStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '8px 12px',
    borderRadius: 10,
    border: `1px solid ${cssVar.border}`,
    background: cssVar.well,
    color: cssVar.text,
    fontSize: 13.5,
    fontFamily: 'inherit',
  }
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13 }}>
      {label && <span style={{ color: cssVar.text, fontWeight: 500 }}>{label}</span>}
      {variant === 'longText' ? (
        <textarea
          rows={3}
          disabled={interactionLocked}
          value={value}
          placeholder={placeholder}
          onChange={e => store.setLocalData(path, e.target.value)}
          style={inputStyle}
        />
      ) : (
        <input
          type={variant === 'number' ? 'number' : 'text'}
          disabled={interactionLocked}
          value={value}
          placeholder={placeholder}
          onChange={(e) => store.setLocalData(path, e.target.value)}
          style={inputStyle}
        />
      )}
    </label>
  )
}

export const LensDateTimeInput: React.FC<ComponentRenderProps> = ({ node, store, interactionLocked }) => {
  const valueProp = nodeProp(node, 'value')
  const path = isBinding(valueProp) ? valueProp['@path'] : `/dates/${node.id}`
  const value = useResolvedProp<string>(store, { '@path': path }, '')
  const label = nodeProp<string>(node, 'label')
  const enableTime = Boolean(nodeProp(node, 'enableTime'))
  const enableDate = nodeProp(node, 'enableDate') !== false || !enableTime
  const type = enableDate && enableTime ? 'datetime-local' : enableTime ? 'time' : 'date'
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13 }}>
      {label && <span style={{ color: cssVar.text, fontWeight: 500 }}>{label}</span>}
      <input
        type={type}
        disabled={interactionLocked}
        value={value}
        onChange={e => store.setLocalData(path, e.target.value)}
        style={{
          width: '100%', boxSizing: 'border-box', padding: '8px 12px',
          borderRadius: 10, border: `1px solid ${cssVar.border}`,
          background: cssVar.well, color: cssVar.text, fontSize: 13.5,
        }}
      />
    </label>
  )
}

const LensCalloutWrapper: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const content = useResolvedProp<string>(store, nodeProp(node, 'content') ?? nodeProp(node, 'text'), '')
  return (
    <LensCallout
      title={nodeProp<string>(node, 'title')}
      content={String(content ?? '')}
      tone={nodeProp<string>(node, 'tone')}
    />
  )
}

const LensProgressWrapper: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const value = useResolvedProp<number>(store, nodeProp(node, 'value'), 0)
  return (
    <LensProgress
      value={Number(value) || 0}
      max={nodeProp<number>(node, 'max')}
      label={nodeProp<string>(node, 'label')}
      caption={nodeProp<string>(node, 'caption')}
      variant={nodeProp<'bar' | 'ring'>(node, 'variant')}
      target={nodeProp<number>(node, 'target')}
      tone={nodeProp<string>(node, 'tone')}
    />
  )
}

const LensStepsWrapper: React.FC<ComponentRenderProps> = ({ node }) => (
  <LensSteps items={nodeProp<Array<StepItem | string>>(node, 'items') ?? []} />
)

const LensKeyValueWrapper: React.FC<ComponentRenderProps> = ({ node }) => (
  <LensKeyValue items={(nodeProp(node, 'items') ?? nodeProp(node, 'pairs') ?? []) as KeyValueItem[]} />
)

const LensQuizWrapper: React.FC<ComponentRenderProps> = ({ node, store }) => (
  <LensQuiz
    surfaceId={store.getSnapshot().surfaceId}
    nodeId={node.id}
    question={nodeProp<string>(node, 'question') ?? ''}
    options={nodeProp<string[]>(node, 'options') ?? []}
    answer={nodeProp<number | string | Array<number | string>>(node, 'answer') ?? 0}
    explain={nodeProp<string>(node, 'explain')}
  />
)

const LensIcon: React.FC<ComponentRenderProps> = ({ node }) => {
  const name = nodeProp(node, 'name')
  return <span aria-hidden="true" style={{ fontSize: 14, color: cssVar.muted }}>{typeof name === 'string' ? name : '•'}</span>
}

const LensModalFallback: React.FC<ComponentRenderProps> = ({ node, renderChild }) => {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div onClick={() => setOpen(true)} style={{ display: 'inline-block' }}>
        {typeof node.trigger === 'string' ? renderChild(node.trigger) : null}
      </div>
      <FullscreenModal open={open} onClose={() => setOpen(false)}>
        {typeof node.content === 'string' ? renderChild(node.content) : null}
      </FullscreenModal>
    </>
  )
}

export const CATALOG_REGISTRY: Record<string, React.FC<ComponentRenderProps>> = {
  Card: LensCard,
  Stack: LensStack,
  Column: LensStack,
  Row: LensStack,
  List: LensStack,
  Tabs: LensTabs,
  Modal: LensModalFallback,
  Divider: LensDivider,
  Text: LensText,
  Icon: LensIcon,
  Badge: LensBadge,
  Stat: LensStat,
  Callout: LensCalloutWrapper,
  Progress: LensProgressWrapper,
  Steps: LensStepsWrapper,
  KeyValue: LensKeyValueWrapper,
  Quiz: LensQuizWrapper,
  ImageGallery: LensImageGallery,
  File: LensFile,
  Table: LensTable,
  Chart: LensChart,
  Button: LensButton,
  Select: LensSelect,
  ChoicePicker: LensChoicePicker,
  CheckBox: LensCheckBox,
  CheckList: LensCheckList,
  Slider: LensSlider,
  TextField: LensTextField,
  DateTimeInput: LensDateTimeInput,
}

const ghostBtnStyle: React.CSSProperties = {
  padding: '4px 10px',
  borderRadius: 6,
  border: `1px solid ${cssVar.border}`,
  background: 'transparent',
  color: cssVar.muted,
  fontSize: 12,
  cursor: 'pointer',
}

function downloadBlob(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
