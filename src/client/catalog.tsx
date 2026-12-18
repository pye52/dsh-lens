import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { isBinding } from '../shared/schema.js'
import { LensFile, LensImageGallery } from './attachments.js'
import { typography } from './typography.js'
import type { SurfaceStore } from '../shared/reducer.js'
import type { A2UIComponentNode } from '../shared/types.js'
import { useLensT } from './locale.js'
import { submissionErrors } from './validation.js'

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

const cssVar = {
  bg: 'var(--dsw-alias-bg-layer-1, #ffffff)',
  bgMuted: 'var(--dsw-alias-card-fill, #f6f7f9)',
  border: 'var(--dsw-alias-border-l2, #e5e7eb)',
  text: 'var(--dsw-alias-label-primary, #111827)',
  muted: 'var(--dsw-alias-label-secondary, #6b7280)',
  accent: 'var(--dsw-alias-state-business-primary, #2563eb)',
  accentText: 'var(--dsw-alias-label-on-color, #ffffff)',
  badgeNeutralBg: 'var(--dsw-alias-bg-module-platform, #f3f4f6)',
  badgeNeutralText: 'var(--dsw-alias-label-secondary, #374151)',
  badgeInfoBg: 'var(--dsw-alias-state-business-tertiary, #dbeafe)',
  badgeInfoText: 'var(--dsw-alias-state-business-primary, #1d4ed8)',
  badgeSuccessBg: 'var(--dsw-alias-state-success-tertiary, #dcfce7)',
  badgeSuccessText: 'var(--dsw-alias-state-success-primary, #15803d)',
  badgeWarnBg: 'var(--dsw-alias-state-warn-tertiary, #fef3c7)',
  badgeWarnText: 'var(--dsw-alias-state-warn-label, #b45309)',
  badgeDangerBg: 'var(--dsw-alias-file-diff-deleted-bg, #fee2e2)',
  badgeDangerText: 'var(--dsw-alias-state-error-primary, #b91c1c)',
}

export const LensCard: React.FC<ComponentRenderProps> = ({ node, renderChild }) => {
  const title = node.props?.title as string | undefined
  const subtitle = node.props?.subtitle as string | undefined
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
      }}
    >
      {(title || subtitle) && (
        <div>
          {title && <div style={{ ...typography.title, color: cssVar.text }}>{title}</div>}
          {subtitle && <div style={{ ...typography.caption, color: cssVar.muted, marginTop: 4 }}>{subtitle}</div>}
        </div>
      )}
      {node.children?.map((id) => (
        <React.Fragment key={id}>{renderChild(id)}</React.Fragment>
      ))}
    </section>
  )
}

export const LensStack: React.FC<ComponentRenderProps> = ({ node, renderChild }) => {
  const direction = node.props?.direction === 'row' ? 'row' : 'column'
  const gap = typeof node.props?.gap === 'number' ? node.props.gap : 10
  const wrap = node.props?.wrap ? 'wrap' : 'nowrap'
  return (
    <div style={{ display: 'flex', flexDirection: direction, gap, flexWrap: wrap }}>
      {node.children?.map((id) => (
        <React.Fragment key={id}>{renderChild(id)}</React.Fragment>
      ))}
    </div>
  )
}

export const LensTabs: React.FC<ComponentRenderProps> = ({ node, renderChild }) => {
  const t = useLensT()
  const labels = (node.props?.labels as string[] | undefined) ?? []
  const children = node.children ?? []
  const [active, setActive] = useState(0)
  return (
    <div>
      <div style={{ display: 'flex', gap: 6, borderBottom: `1px solid ${cssVar.border}`, marginBottom: 10 }}>
        {children.map((id, idx) => (
          <button
            key={id}
            type="button"
            onClick={() => setActive(idx)}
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

export const LensDivider: React.FC<ComponentRenderProps> = () => (
  <div style={{ height: 1, background: cssVar.border, width: '100%' }} />
)

export const plainTextStyle: React.CSSProperties = {
  ...typography.body,
  fontFamily: 'inherit',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
}

export const LensText: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const text = useResolvedProp<string>(store, node.props?.text, '')
  const variant = (node.props?.variant as string | undefined) ?? 'body'
  const styles: Record<string, React.CSSProperties> = {
    h1: { ...typography.title, color: cssVar.text },
    h2: { ...typography.subtitle, color: cssVar.text },
    body: { color: cssVar.text },
    caption: { ...typography.caption, color: cssVar.muted },
    muted: { ...typography.caption, color: cssVar.muted },
  }
  return <div style={{ ...plainTextStyle, ...(styles[variant] ?? styles.body) }}>{text}</div>
}

export const LensBadge: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const label = useResolvedProp<string>(store, node.props?.label, '')
  const tone = (node.props?.tone as string | undefined) ?? 'neutral'
  const bgMap: Record<string, string> = {
    neutral: cssVar.badgeNeutralBg,
    info: cssVar.badgeInfoBg,
    success: cssVar.badgeSuccessBg,
    warn: cssVar.badgeWarnBg,
    danger: cssVar.badgeDangerBg,
  }
  const colorMap: Record<string, string> = {
    neutral: cssVar.badgeNeutralText,
    info: cssVar.badgeInfoText,
    success: cssVar.badgeSuccessText,
    warn: cssVar.badgeWarnText,
    danger: cssVar.badgeDangerText,
  }
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 999,
        ...typography.badge,
        background: bgMap[tone] ?? bgMap.neutral,
        color: colorMap[tone] ?? colorMap.neutral,
      }}
    >
      {label}
    </span>
  )
}

export const LensStat: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const label = useResolvedProp<string>(store, node.props?.label, '')
  const value = useResolvedProp<string | number>(store, node.props?.value, '—')
  const delta = useResolvedProp<string | undefined>(store, node.props?.delta, undefined)
  const deltaColor = delta?.startsWith('+')
    ? cssVar.badgeSuccessText
    : delta?.startsWith('-')
      ? cssVar.badgeDangerText
      : cssVar.accent
  return (
    <div
      style={{
        background: cssVar.bg,
        border: `1px solid ${cssVar.border}`,
        borderRadius: 10,
        padding: '12px 14px',
        minWidth: 120,
        flex: 1,
      }}
    >
      <div style={{ fontSize: 12, color: cssVar.muted }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: cssVar.text, marginTop: 2 }}>{String(value)}</div>
      {delta && <div style={{ fontSize: 12, fontWeight: 500, color: deltaColor, marginTop: 2 }}>{delta}</div>}
    </div>
  )
}

export const LensTable: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const t = useLensT()
  const columns = (node.props?.columns as Array<{ key: string; label: string }> | undefined) ?? []
  const rawRows = useResolvedProp<Array<Record<string, unknown>>>(store, node.props?.rows, [])
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [asc, setAsc] = useState(true)

  const sortedRows = useMemo(() => {
    if (!sortKey) return rawRows
    return [...rawRows].sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]
      if (typeof av === 'number' && typeof bv === 'number') return asc ? av - bv : bv - av
      return asc ? String(av ?? '').localeCompare(String(bv ?? '')) : String(bv ?? '').localeCompare(String(av ?? ''))
    })
  }, [rawRows, sortKey, asc])

  const exportCsv = () => {
    const header = columns.map((c) => JSON.stringify(c.label)).join(',')
    const body = rawRows
      .map((r) => columns.map((c) => JSON.stringify(r[c.key] ?? '')).join(','))
      .join('\n')
    downloadBlob(`${node.id}.csv`, `${header}\n${body}`, 'text/csv;charset=utf-8')
  }

  return (
    <div>
      <div style={{ overflowX: 'auto', border: `1px solid ${cssVar.border}`, borderRadius: 8 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', ...typography.table }}>
          <thead>
            <tr>
              {columns.map((col) => {
                const isSorted = sortKey === col.key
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
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderBottom: `1px solid ${cssVar.border}`,
                      background: cssVar.bgMuted,
                      color: isSorted ? cssVar.accent : cssVar.text,
                      fontWeight: 600,
                      cursor: 'pointer',
                      userSelect: 'none',
                    }}
                  >
                    {col.label} {isSorted ? (asc ? '▲' : '▼') : ''}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row, idx) => (
              <tr
                key={idx}
                style={{
                  borderBottom: idx < sortedRows.length - 1 ? `1px solid ${cssVar.border}` : 'none',
                }}
              >
                {columns.map((col) => (
                  <td key={col.key} style={{ padding: '8px 10px', color: cssVar.text }}>
                    {String(row[col.key] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
        <button type="button" onClick={exportCsv} style={ghostBtnStyle}>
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
    </div>
  )
}

function truncateLabel(label: string, max = 10): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label
}

export const LensChart: React.FC<ComponentRenderProps> = ({ node, store }) => {
  const t = useLensT()
  const kind = (node.props?.kind as 'bar' | 'line' | 'pie' | undefined) ?? 'bar'
  const data = useResolvedProp<Array<{ label: string; value: number }>>(store, node.props?.data, [])
  const [hovered, setHovered] = useState<number | null>(null)
  const maxVal = Math.max(1, ...data.map((d) => Number(d.value) || 0))
  const palette = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0891b2']
  const gridYs = [15, 52, 88]

  if (data.length === 0) return <div style={{ fontSize: 12, color: cssVar.muted }}>{t('chart.empty')}</div>

  return (
    <div>
      {kind === 'pie' ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <svg width={150} height={150} viewBox="0 0 100 100">
            {(() => {
              const total = data.reduce((acc, d) => acc + Math.max(0, d.value), 0) || 1
              let offset = 0
              return data.map((d, i) => {
                const frac = Math.max(0, d.value) / total
                const dash = frac * 100
                const el = (
                  <circle
                    key={d.label}
                    r={25}
                    cx={50}
                    cy={50}
                    fill="transparent"
                    stroke={palette[i % palette.length]}
                    strokeWidth={hovered === i ? 28 : 24}
                    strokeDasharray={`${dash} ${100 - dash}`}
                    strokeDashoffset={-offset}
                    pathLength={100}
                    onMouseEnter={() => setHovered(i)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    <title>{`${d.label}: ${d.value}`}</title>
                  </circle>
                )
                offset += dash
                return el
              })
            })()}
          </svg>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: cssVar.text }}>
            {data.map((d, i) => (
              <div key={d.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: palette[i % palette.length] }} />
                <span>
                  {d.label}: <strong>{d.value}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <svg width="100%" height={160} viewBox="0 0 400 160" style={{ overflow: 'visible' }}>
          {gridYs.map((gy) => (
            <line
              key={gy}
              x1={24}
              y1={gy}
              x2={376}
              y2={gy}
              stroke={cssVar.border}
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          ))}
          {kind === 'bar' &&
            data.map((d, i) => {
              const barW = Math.max(14, 340 / data.length - 10)
              const x = 30 + i * (340 / data.length)
              const h = (Math.max(0, d.value) / maxVal) * 110
              const y = 125 - h
              return (
                <g key={d.label} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}>
                  <title>{`${d.label}: ${d.value}`}</title>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={4}
                    fill={palette[i % palette.length]}
                    opacity={hovered === null || hovered === i ? 1 : 0.45}
                  />
                  <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize={10} fill={cssVar.text}>
                    {d.value}
                  </text>
                  <text x={x + barW / 2} y={145} textAnchor="middle" fontSize={10} fill={cssVar.muted}>
                    {truncateLabel(d.label)}
                  </text>
                </g>
              )
            })}
          {kind === 'line' && (
            <>
              <polyline
                fill="none"
                stroke={palette[0]}
                strokeWidth={2.5}
                points={data
                  .map((d, i) => {
                    const x = 30 + (i * 340) / Math.max(1, data.length - 1)
                    const y = 125 - (Math.max(0, d.value) / maxVal) * 110
                    return `${x},${y}`
                  })
                  .join(' ')}
              />
              {data.map((d, i) => {
                const x = 30 + (i * 340) / Math.max(1, data.length - 1)
                const y = 125 - (Math.max(0, d.value) / maxVal) * 110
                const active = hovered === i
                return (
                  <g key={d.label} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}>
                    <title>{`${d.label}: ${d.value}`}</title>
                    <circle cx={x} cy={y} r={active ? 6 : 4} fill={palette[0]} />
                    {active && (
                      <text x={x} y={y - 9} textAnchor="middle" fontSize={10} fontWeight={600} fill={cssVar.text}>
                        {d.value}
                      </text>
                    )}
                    <text x={x} y={145} textAnchor="middle" fontSize={10} fill={cssVar.muted}>
                      {truncateLabel(d.label)}
                    </text>
                  </g>
                )
              })}
            </>
          )}
        </svg>
      )}
    </div>
  )
}

export const LensButton: React.FC<ComponentRenderProps> = ({
  node, store, form, interactionLocked, onTriggerAction,
}) => {
  const t = useLensT()
  const [errors, setErrors] = useState<string[]>([])
  const label = (node.props?.label as string | undefined) ?? node.action?.label ?? t('button.defaultLabel')
  const isPrimary = node.props?.variant !== 'secondary'

  useEffect(() => {
    if (!errors.length) return
    const clear = () => setErrors([])
    return form ? form.subscribe(clear) : store.subscribePath('', clear)
  }, [errors, form, store])

  function trigger() {
    const data = form ? form.read() : store.getSnapshot().dataModel
    const checks = node['@checks']
    if (checks?.length) {
      const failures = submissionErrors(checks, data, t('surface.invalid'))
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
        disabled={interactionLocked}
        onClick={trigger}
        style={{
          padding: '8px 16px',
          borderRadius: 8,
          border: isPrimary ? 'none' : `1px solid ${cssVar.border}`,
          background: isPrimary ? cssVar.accent : cssVar.bg,
          color: isPrimary ? cssVar.accentText : cssVar.text,
          opacity: interactionLocked ? 0.55 : 1,
          cursor: interactionLocked ? 'not-allowed' : 'pointer',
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
  const path = isBinding(node.props?.value) ? node.props.value['@path'] : `/inputs/${node.id}`
  const value = useResolvedProp<string>(store, { '@path': path }, '')
  const options = (node.props?.options as Array<{ label: string; value: string }> | undefined) ?? []
  const label = node.props?.label as string | undefined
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
          borderRadius: 8,
          border: `1px solid ${cssVar.border}`,
          background: cssVar.bg,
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

export const LensCheckList: React.FC<ComponentRenderProps> = ({ node, store, interactionLocked }) => {
  const path = isBinding(node.props?.items) ? node.props.items['@path'] : `/checklists/${node.id}`
  const items = useResolvedProp<Array<{ id: string; label: string; checked: boolean }>>(store, { '@path': path }, [])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {items.map((item, idx) => (
        <label key={item.id ?? idx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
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
  const path = isBinding(node.props?.value) ? node.props.value['@path'] : `/sliders/${node.id}`
  const min = typeof node.props?.min === 'number' ? node.props.min : 0
  const max = typeof node.props?.max === 'number' ? node.props.max : 100
  const step = typeof node.props?.step === 'number' ? node.props.step : 1
  const label = node.props?.label as string | undefined
  const value = useResolvedProp<number>(store, { '@path': path }, min)
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ color: cssVar.muted }}>{label}</span>
        <strong>{value}</strong>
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
  const path = isBinding(node.props?.value) ? node.props.value['@path'] : `/fields/${node.id}`
  const value = useResolvedProp<string>(store, { '@path': path }, '')
  const label = node.props?.label as string | undefined
  const placeholder = node.props?.placeholder as string | undefined
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13 }}>
      {label && <span style={{ color: cssVar.text, fontWeight: 500 }}>{label}</span>}
      <input
        type="text"
        disabled={interactionLocked}
        value={value}
        placeholder={placeholder}
        onChange={(e) => store.setLocalData(path, e.target.value)}
        style={{
          width: '100%',
          boxSizing: 'border-box',
          padding: '8px 12px',
          borderRadius: 8,
          border: `1px solid ${cssVar.border}`,
          background: cssVar.bg,
          color: cssVar.text,
          fontSize: 13.5,
        }}
      />
    </label>
  )
}

export const CATALOG_REGISTRY: Record<string, React.FC<ComponentRenderProps>> = {
  Card: LensCard,
  Stack: LensStack,
  Tabs: LensTabs,
  Divider: LensDivider,
  Text: LensText,
  Badge: LensBadge,
  Stat: LensStat,
  ImageGallery: LensImageGallery,
  File: LensFile,
  Table: LensTable,
  Chart: LensChart,
  Button: LensButton,
  Select: LensSelect,
  CheckList: LensCheckList,
  Slider: LensSlider,
  TextField: LensTextField,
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
