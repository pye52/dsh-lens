import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { csvEscapeCell } from './theme.js'
import { typography } from './typography.js'

type Point = { label: string; value: number }
type Props = {
  data: Point[]
  kind: 'line' | 'bar'
  colors: { text: string; muted: string; border: string; bg: string }
  palette: readonly string[]
}

const font = '12px system-ui, sans-serif'

export function chartLayout(data: Point[], kind: Props['kind'], viewport: number, measure: (text: string) => number) {
  const values = data.map(point => point.value)
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  const span = max - min || 1
  const scale = 10 ** Math.floor(Math.log10(span / 4))
  const step = [1, 2, 2.5, 5, 10].map(n => n * scale).find(n => n >= span / 5)!
  const start = Math.floor(min / step)
  const end = Math.ceil((min === max ? 1 : max) / step)
  const ticks = Array.from({ length: end - start + 1 }, (_, i) => Number(((start + i) * step).toPrecision(12)))
  const labels = data.map(({ label }) => label.length > 12 ? label.slice(0, 11) + '…' : label)
  const labelWidth = Math.max(...labels.map(measure))
  const left = Math.ceil(Math.max(...ticks.map(n => measure(String(n)))) + 12)
  const gap = labelWidth + 14
  const available = viewport - left - 8
  const padding = Math.max(available / data.length, labelWidth, kind === 'bar' ? 32 : 16) / 2
  const last = data.length - 1
  const intervals = Math.max(1, last)
  const pitch = Math.max(kind === 'bar' ? 32 : 16, (available - padding * 2) / intervals, gap / intervals)
  const width = Math.ceil(left + 2 * padding + (data.length - 1) * pitch + 8)
  const height = Math.round(Math.min(320, Math.max(220, viewport * 0.32)))
  const bottom = height - 32
  const x = (i: number) => left + padding + pitch * i
  const y = (v: number) => bottom - ((v / step - start) / (end - start)) * (bottom - 16)
  const stride = Math.ceil(gap / pitch)
  const shown = labels.map((label, i) =>
    i === 0 || i === last || (i % stride === 0 && last - i >= stride) ? label : null,
  )
  return { ticks, left, width, height, bottom, pitch, x, y, shown }
}

export function CartesianChart({ data, kind, colors, palette }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState(640)
  const [hover, setHover] = useState<number | null>(null)
  useLayoutEffect(() => {
    const element = container.current
    if (!element) return
    if (element.clientWidth > 0) setViewport(element.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setViewport(Math.floor(entry.contentRect.width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const layout = useMemo(() => {
    const ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
    if (ctx) ctx.font = font
    return chartLayout(data, kind, viewport, text => ctx?.measureText(text).width ?? text.length * 8)
  }, [data, kind, viewport])
  const { width, height, bottom, left, pitch, ticks, x, y, shown } = layout
  const radius = Math.min(4, Math.max(2, pitch / 10))
  const bar = Math.min(54, pitch * 0.65)
  const active = hover === null ? undefined : data[hover]
  const scroll = container.current?.scrollLeft ?? 0
  const tooltipX = Math.min(viewport - 4, Math.max(4, x(hover ?? 0) - scroll))
  return (
    <div style={{ position: 'relative', width: '100%', minWidth: 0 }}>
      <div ref={container} style={{ overflowX: 'auto' }} onScroll={() => setHover(null)}>
        <svg width={width} height={height} style={{ font, display: 'block', maxWidth: 'none', ...typography.tabular }}
          onMouseLeave={() => setHover(null)} onMouseMove={event => {
            const dx = event.clientX - event.currentTarget.getBoundingClientRect().left
            const index = Math.round((dx - x(0)) / pitch)
            setHover(dx >= left && index >= 0 && index < data.length ? index : null)
          }}>
          {ticks.map(tick => (
            <g key={tick}>
              <text x={left - 10} y={y(tick)} dy="0.35em" fill={colors.muted} textAnchor="end">{tick}</text>
              <line x1={left} x2={width - 8} y1={y(tick)} y2={y(tick)}
                stroke={colors.border} strokeDasharray={tick === 0 ? undefined : '3 3'} />
            </g>
          ))}
          {active && hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={16} y2={bottom} stroke={colors.muted} strokeDasharray="3 3" />
          )}
          {kind === 'line' && (
            <polyline fill="none" stroke={palette[0]} strokeWidth={2.25} strokeLinejoin="round"
              points={data.map((d, i) => [x(i), y(d.value)].join(',')).join(' ')} />
          )}
          {data.map((d, i) => (
            <g key={i}>
              {kind === 'line' ? (
                <circle cx={x(i)} cy={y(d.value)} r={hover === i ? 5 : radius} fill={palette[0]} />
              ) : (
                <rect x={x(i) - bar / 2} y={Math.min(y(0), y(d.value))} width={bar}
                  height={Math.abs(y(0) - y(d.value))} rx={3}
                  fill={palette[i % palette.length]} opacity={!active || hover === i ? 1 : 0.55} />
              )}
              {kind === 'bar' && pitch >= String(d.value).length * 8 + 10 && (
                <text x={x(i)} y={y(d.value) + (d.value < 0 ? 13 : -5)} textAnchor="middle" fill={colors.text}>
                  {d.value}
                </text>
              )}
              {shown[i] && <text x={x(i)} y={height - 10} textAnchor="middle" fill={colors.muted}>{shown[i]}</text>}
            </g>
          ))}
        </svg>
      </div>
      {active && (
        <div role="tooltip" style={{
          position: 'absolute', top: y(active.value) < 56 ? 62 : 4, left: tooltipX,
          transform: 'translateX(-' + tooltipX / viewport * 100 + '%)',
          width: 'max-content', maxWidth: '90%', boxSizing: 'border-box', pointerEvents: 'none', overflowWrap: 'anywhere',
          font, padding: '6px 10px', borderRadius: 6, background: colors.bg, color: colors.text,
          border: '1px solid ' + colors.border, ...typography.tabular,
        }}>{active.label} · <strong>{active.value}</strong></div>
      )}
    </div>
  )
}

export interface ChartSeriesItem {
  label?: string
  values: Array<number | null>
  kind?: 'bar' | 'line' | 'area'
  axis?: 'left' | 'right'
}

function niceTicks(values: number[]) {
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  const span = max - min || 1
  const scale = 10 ** Math.floor(Math.log10(span / 4))
  const step = [1, 2, 2.5, 5, 10].map(n => n * scale).find(n => n >= span / 5) ?? scale
  const start = Math.floor(min / step)
  const end = Math.ceil((min === max ? 1 : max) / step)
  const ticks = Array.from({ length: end - start + 1 }, (_, i) => Number(((start + i) * step).toPrecision(12)))
  return { ticks, start, end, step }
}

export function serializeChartCsv(
  categories: string[],
  series: ChartSeriesItem[],
): string {
  const header = ['label', ...series.map((s, i) => s.label ?? `series_${i + 1}`)].map(csvEscapeCell).join(',')
  const rows = categories.map((cat, i) =>
    [cat, ...series.map(s => s.values[i] ?? '')].map(csvEscapeCell).join(','),
  )
  return [header, ...rows].join('\n')
}

export const MultiSeriesChart: React.FC<{
  categories: string[]
  series: ChartSeriesItem[]
  kind: 'bar' | 'hbar' | 'line' | 'area'
  stacked?: boolean
  unit?: string
  unitRight?: string
  colors: { text: string; muted: string; border: string; bg: string }
  palette: readonly string[]
}> = ({ categories, series, kind, stacked = false, unit, unitRight, colors, palette }) => {
  const [hidden, setHidden] = useState<Set<number>>(() => new Set())
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const visible = series.map((s, idx) => ({ s, idx })).filter(({ idx }) => !hidden.has(idx))

  const toggleSeries = (idx: number) => {
    setHidden(prev => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else if (next.size < series.length - 1) next.add(idx)
      return next
    })
  }

  if (kind === 'hbar') {
    const allVals = visible.flatMap(({ s }) => s.values.map(v => (typeof v === 'number' ? Math.max(0, v) : 0)))
    const maxVal = Math.max(1, ...allVals)
    const totals = categories.map((_, i) =>
      visible.reduce((acc, { s }) => acc + (typeof s.values[i] === 'number' ? Math.max(0, s.values[i]!) : 0), 0),
    )
    const scaleMax = stacked ? Math.max(1, ...totals) : maxVal
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', ...typography.tabular }}>
        {series.length > 1 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 12 }}>
            {series.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => toggleSeries(i)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  border: 'none', background: 'none', padding: 0, cursor: 'pointer',
                  color: hidden.has(i) ? colors.muted : colors.text,
                  opacity: hidden.has(i) ? 0.5 : 1, fontSize: 12,
                }}
              >
                <span style={{ width: 9, height: 9, borderRadius: 2, background: palette[i % palette.length] }} />
                {s.label ?? `#${i + 1}`}
              </button>
            ))}
          </div>
        )}
        {categories.map((cat, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(64px, 120px) 1fr auto', gap: 10, alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, color: colors.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat}</span>
            {stacked ? (
              <div style={{ display: 'flex', height: 14, borderRadius: 4, overflow: 'hidden', background: 'rgba(128,128,128,0.12)' }}>
                {visible.map(({ s, idx }) => {
                  const v = typeof s.values[i] === 'number' ? Math.max(0, s.values[i]!) : 0
                  return <div key={idx} style={{ width: `${(v / scaleMax) * 100}%`, background: palette[idx % palette.length] }} title={`${s.label ?? ''}: ${v}`} />
                })}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {visible.map(({ s, idx }) => {
                  const v = typeof s.values[i] === 'number' ? Math.max(0, s.values[i]!) : 0
                  return (
                    <div key={idx} style={{ height: visible.length > 1 ? 8 : 14, borderRadius: 4, background: 'rgba(128,128,128,0.10)', overflow: 'hidden' }}>
                      <div style={{ width: `${(v / scaleMax) * 100}%`, height: '100%', borderRadius: 4, background: palette[idx % palette.length] }} />
                    </div>
                  )
                })}
              </div>
            )}
            <span style={{ fontSize: 12, color: colors.muted }}>
              {stacked ? totals[i] : visible.map(({ s }) => s.values[i] ?? '—').join(' / ')}{unit ? ` ${unit}` : ''}
            </span>
          </div>
        ))}
      </div>
    )
  }

  const leftSeries = visible.filter(({ s }) => s.axis !== 'right')
  const rightSeries = visible.filter(({ s }) => s.axis === 'right')
  const leftVals = stacked
    ? categories.map((_, i) =>
        leftSeries.reduce((acc, { s }) => acc + (typeof s.values[i] === 'number' ? s.values[i]! : 0), 0),
      )
    : leftSeries.flatMap(({ s }) => s.values.filter((v): v is number => typeof v === 'number'))
  const leftScale = niceTicks(leftVals.length ? leftVals : [0, 1])
  const rightVals = rightSeries.flatMap(({ s }) => s.values.filter((v): v is number => typeof v === 'number'))
  const rightScale = rightVals.length ? niceTicks(rightVals) : null

  const width = Math.max(420, categories.length * 64)
  const height = 250
  const leftPad = 48
  const rightPad = rightScale ? 48 : 16
  const topPad = 18
  const bottom = height - 30
  const innerW = width - leftPad - rightPad
  const count = Math.max(1, categories.length)
  const stepX = innerW / count
  const xCenter = (i: number) => leftPad + stepX * i + stepX / 2
  const yLeft = (v: number) =>
    bottom - ((v / leftScale.step - leftScale.start) / (leftScale.end - leftScale.start)) * (bottom - topPad)
  const yRight = (v: number) => {
    const rs = rightScale ?? leftScale
    return bottom - ((v / rs.step - rs.start) / (rs.end - rs.start)) * (bottom - topPad)
  }

  const barSeries = leftSeries.filter(({ s }) => (s.kind ?? kind) === 'bar')
  const barGroupW = Math.min(48, stepX * 0.68)
  const singleBarW = stacked ? barGroupW : barGroupW / Math.max(1, barSeries.length)

  return (
    <div style={{ position: 'relative', width: '100%', minWidth: 0 }}>
      {(series.length > 1 || unit || unitRight) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6, fontSize: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {series.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => toggleSeries(i)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  border: 'none', background: 'none', padding: 0, cursor: 'pointer',
                  color: hidden.has(i) ? colors.muted : colors.text,
                  opacity: hidden.has(i) ? 0.45 : 1, fontSize: 12,
                }}
              >
                <span style={{ width: 10, height: (s.kind ?? kind) === 'line' ? 3 : 9, borderRadius: 2, background: palette[i % palette.length] }} />
                <span>{s.label ?? `Series ${i + 1}`}</span>
              </button>
            ))}
          </div>
          <span style={{ color: colors.muted, fontSize: 11.5 }}>
            {unit ?? ''}{unit && unitRight ? ' · ' : ''}{unitRight ? `↗ ${unitRight}` : ''}
          </span>
        </div>
      )}
      <div style={{ overflowX: 'auto' }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', minWidth: Math.min(width, 320), height: 'auto', display: 'block', font, ...typography.tabular }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {leftScale.ticks.map((tick, ti) => (
            <g key={tick}>
              <text x={leftPad - 8} y={yLeft(tick)} dy="0.35em" textAnchor="end" fill={colors.muted}>{tick}</text>
              <line x1={leftPad} x2={width - rightPad} y1={yLeft(tick)} y2={yLeft(tick)} stroke={colors.border} strokeDasharray={tick === 0 ? undefined : '3 3'} />
              {rightScale && rightScale.ticks[ti] !== undefined && (
                <text x={width - rightPad + 8} y={yRight(rightScale.ticks[ti])} dy="0.35em" textAnchor="start" fill={colors.muted}>
                  {rightScale.ticks[ti]}
                </text>
              )}
            </g>
          ))}

          {/* Stacked or grouped bars */}
          {categories.map((_, ci) => {
            let stackPos = 0
            return barSeries.map(({ s, idx }, bi) => {
              const raw = s.values[ci]
              if (typeof raw !== 'number') return null
              const color = palette[idx % palette.length]
              if (stacked) {
                const y0 = yLeft(stackPos)
                stackPos += Math.max(0, raw)
                const y1 = yLeft(stackPos)
                return (
                  <rect
                    key={`${idx}-${ci}`}
                    x={xCenter(ci) - barGroupW / 2}
                    y={Math.min(y0, y1)}
                    width={barGroupW}
                    height={Math.abs(y0 - y1)}
                    rx={2}
                    fill={color}
                    opacity={hoverIdx === null || hoverIdx === ci ? 1 : 0.55}
                    onMouseEnter={() => setHoverIdx(ci)}
                  />
                )
              }
              const bx = xCenter(ci) - barGroupW / 2 + bi * singleBarW
              return (
                <rect
                  key={`${idx}-${ci}`}
                  x={bx}
                  y={Math.min(yLeft(0), yLeft(raw))}
                  width={Math.max(2, singleBarW - 2)}
                  height={Math.abs(yLeft(0) - yLeft(raw))}
                  rx={2}
                  fill={color}
                  opacity={hoverIdx === null || hoverIdx === ci ? 1 : 0.55}
                  onMouseEnter={() => setHoverIdx(ci)}
                />
              )
            })
          })}

          {/* Lines & Areas */}
          {visible
            .filter(({ s }) => (s.kind ?? kind) === 'line' || (s.kind ?? kind) === 'area')
            .map(({ s, idx }) => {
              const yFn = s.axis === 'right' ? yRight : yLeft
              const color = palette[idx % palette.length]
              const pts = s.values
                .map((v, i) => (typeof v === 'number' ? { i, x: xCenter(i), y: yFn(v) } : null))
                .filter((p): p is { i: number; x: number; y: number } => p !== null)
              if (!pts.length) return null
              const linePath = pts.map(p => `${p.x},${p.y}`).join(' ')
              const isArea = (s.kind ?? kind) === 'area'
              return (
                <g key={`line-${idx}`}>
                  {isArea && (
                    <polygon
                      fill={color}
                      fillOpacity={0.14}
                      points={`${pts[0].x},${yFn(0)} ${linePath} ${pts[pts.length - 1].x},${yFn(0)}`}
                    />
                  )}
                  <polyline fill="none" stroke={color} strokeWidth={2.25} strokeLinejoin="round" points={linePath} />
                  {pts.map(p => (
                    <circle
                      key={p.i}
                      cx={p.x}
                      cy={p.y}
                      r={hoverIdx === p.i ? 5 : 3.2}
                      fill={color}
                      onMouseEnter={() => setHoverIdx(p.i)}
                    />
                  ))}
                </g>
              )
            })}

          {categories.map((cat, i) => (
            <text
              key={`x-${i}`}
              x={xCenter(i)}
              y={height - 10}
              textAnchor="middle"
              fill={colors.muted}
              onMouseEnter={() => setHoverIdx(i)}
            >
              {cat.length > 10 ? cat.slice(0, 9) + '…' : cat}
            </text>
          ))}
        </svg>
      </div>
      {hoverIdx !== null && categories[hoverIdx] !== undefined && (
        <div
          role="tooltip"
          style={{
            position: 'absolute', top: 28, right: 8,
            pointerEvents: 'none', fontSize: 12, padding: '6px 10px',
            borderRadius: 8, background: colors.bg, color: colors.text,
            border: `1px solid ${colors.border}`, boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            ...typography.tabular,
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 3 }}>{categories[hoverIdx]}</div>
          {visible.map(({ s, idx }) => (
            <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: palette[idx % palette.length] }} />
              <span>{s.label ?? `Series ${idx + 1}`}:</span>
              <strong>{s.values[hoverIdx] ?? '—'}{s.axis === 'right' ? unitRight ?? '' : unit ?? ''}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
