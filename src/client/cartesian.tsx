import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { csvEscapeCell, formatStatNumber } from './theme.js'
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
  const outerRef = useRef<HTMLDivElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState(640)
  const [hover, setHover] = useState<number | null>(null)
  useLayoutEffect(() => {
    const element = outerRef.current
    if (!element) return
    const update = (raw: number) => {
      const next = Math.max(240, Math.min(2000, Math.floor(raw)))
      setViewport(prev => (Math.abs(prev - next) >= 2 ? next : prev))
    }
    if (element.clientWidth > 0) update(element.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) update(entry.contentRect.width)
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
    <div ref={outerRef} style={{ position: 'relative', width: '100%', minWidth: 0, maxWidth: '100%' }}>
      <div ref={container} style={{ width: 0, minWidth: '100%', overflowX: 'auto' }} onScroll={() => setHover(null)}>
        <svg width={width} height={height} style={{ font, display: 'block', maxWidth: 'none', ...typography.tabular }}
          onMouseLeave={() => setHover(null)} onMouseMove={event => {
            const dx = event.clientX - event.currentTarget.getBoundingClientRect().left
            const index = Math.round((dx - x(0)) / pitch)
            setHover(dx >= left && index >= 0 && index < data.length ? index : null)
          }}>
          {ticks.map(tick => (
            <g key={tick}>
              <text x={left - 10} y={y(tick)} dy="0.35em" fill={colors.muted} textAnchor="end" fontSize={11.5}>
                {formatStatNumber(tick)}
              </text>
              <line x1={left} x2={width - 8} y1={y(tick)} y2={y(tick)}
                stroke={colors.border} strokeDasharray={tick === 0 ? undefined : '3 3'} />
            </g>
          ))}
          {active && hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={16} y2={bottom} stroke={colors.border} strokeDasharray="3 3" />
          )}
          {kind === 'line' && (
            <polyline fill="none" stroke={palette[0]} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round"
              points={data.map((d, i) => [x(i), y(d.value)].join(',')).join(' ')} />
          )}
          {data.map((d, i) => (
            <g key={i}>
              {kind === 'line' ? (
                <circle className="lens-chart-point" cx={x(i)} cy={y(d.value)} r={hover === i ? 5.5 : radius + 1} fill={palette[0]} stroke={colors.bg} strokeWidth={2} />
              ) : (
                <rect className="lens-chart-bar" x={x(i) - bar / 2} y={Math.min(y(0), y(d.value))} width={bar}
                  height={Math.abs(y(0) - y(d.value))} rx={4}
                  fill={palette[i % palette.length]} opacity={!active || hover === i ? 1 : 0.42} />
              )}
              {kind === 'bar' && pitch >= String(d.value).length * 8 + 10 && (
                <text x={x(i)} y={y(d.value) + (d.value < 0 ? 13 : -5)} textAnchor="middle" fill={colors.text} fontSize={11.5}>
                  {formatStatNumber(d.value)}
                </text>
              )}
              {shown[i] && <text x={x(i)} y={height - 10} textAnchor="middle" fill={colors.muted} fontSize={11.5}>{shown[i]}</text>}
            </g>
          ))}
        </svg>
      </div>
      {active && (
        <div className="lens-chart-tooltip" role="tooltip" style={{
          position: 'absolute', top: y(active.value) < 56 ? 62 : 4, left: tooltipX,
          transform: 'translateX(-' + tooltipX / viewport * 100 + '%)',
          width: 'max-content', maxWidth: '90%', boxSizing: 'border-box', pointerEvents: 'none', overflowWrap: 'anywhere',
          font, padding: '7px 11px', borderRadius: 8, background: colors.bg, color: colors.text,
          border: '1px solid ' + colors.border, boxShadow: '0 4px 16px rgba(15, 23, 42, 0.08)',
          ...typography.tabular,
        }}>{active.label} · <strong>{formatStatNumber(active.value)}</strong></div>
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
  colors: { text: string; muted: string; border: string; bg: string; well?: string }
  palette: readonly string[]
}> = ({ categories, series, kind, stacked = false, unit, unitRight, colors, palette }) => {
  const outerRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState(640)
  const [hidden, setHidden] = useState<Set<number>>(() => new Set())
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const visible = series.map((s, idx) => ({ s, idx })).filter(({ idx }) => !hidden.has(idx))

  useLayoutEffect(() => {
    const el = outerRef.current
    if (!el) return
    const update = (raw: number) => {
      const next = Math.max(240, Math.min(2000, Math.floor(raw)))
      setViewport(prev => (Math.abs(prev - next) >= 2 ? next : prev))
    }
    if (el.clientWidth > 0) update(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) update(entry.contentRect.width)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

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
                className="lens-chart-legend"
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
                  return <div className="lens-progress-fill" key={idx} style={{ width: `${(v / scaleMax) * 100}%`, background: palette[idx % palette.length] }} title={`${s.label ?? ''}: ${v}`} />
                })}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {visible.map(({ s, idx }) => {
                  const v = typeof s.values[i] === 'number' ? Math.max(0, s.values[i]!) : 0
                  return (
                    <div key={idx} style={{ height: visible.length > 1 ? 8 : 14, borderRadius: 4, background: 'rgba(128,128,128,0.10)', overflow: 'hidden' }}>
                      <div className="lens-progress-fill" style={{ width: `${(v / scaleMax) * 100}%`, height: '100%', borderRadius: 4, background: palette[idx % palette.length] }} />
                    </div>
                  )
                })}
              </div>
            )}
            <span style={{ fontSize: 12, color: colors.muted }}>
              {stacked
                ? formatStatNumber(totals[i])
                : visible.map(({ s }) => (typeof s.values[i] === 'number' ? formatStatNumber(s.values[i]!) : '—')).join(' / ')}{unit ? ` ${unit}` : ''}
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

  const maxLeftTickLen = Math.max(...leftScale.ticks.map(t => formatStatNumber(t).length))
  const maxRightTickLen = rightScale ? Math.max(...rightScale.ticks.map(t => formatStatNumber(t).length)) : 0
  const leftPad = Math.max(44, maxLeftTickLen * 7 + 16)
  const rightPad = rightScale ? Math.max(44, maxRightTickLen * 7 + 16) : 18
  const width = Math.max(viewport, categories.length * 72)
  const height = Math.round(Math.min(280, Math.max(210, viewport * 0.34)))
  const topPad = 16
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
  const barGroupW = Math.min(44, stepX * 0.48)
  const singleBarW = stacked ? barGroupW : barGroupW / Math.max(1, barSeries.length)
  const scrollLeft = containerRef.current?.scrollLeft ?? 0
  const rawTooltipX = hoverIdx !== null ? xCenter(hoverIdx) - scrollLeft : 0
  const tooltipX = Math.min(Math.max(8, viewport - 8), Math.max(8, rawTooltipX))

  return (
    <div ref={outerRef} style={{ position: 'relative', width: '100%', minWidth: 0, maxWidth: '100%' }}>
      {(series.length > 1 || unit || unitRight) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, fontSize: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {series.map((s, i) => (
              <button
                className="lens-chart-legend"
                key={i}
                type="button"
                onClick={() => toggleSeries(i)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  border: 'none', background: 'none', padding: 0, cursor: 'pointer',
                  color: hidden.has(i) ? colors.muted : colors.text,
                  opacity: hidden.has(i) ? 0.42 : 1, fontSize: 12, fontWeight: 500,
                }}
              >
                <span style={{ width: 9, height: (s.kind ?? kind) === 'line' ? 3 : 9, borderRadius: 2, background: palette[i % palette.length] }} />
                <span>{s.label ?? `Series ${i + 1}`}</span>
              </button>
            ))}
          </div>
          <span style={{ color: colors.muted, fontSize: 11.5 }}>
            {unit ?? ''}{unit && unitRight ? ' · ' : ''}{unitRight ? `↗ ${unitRight}` : ''}
          </span>
        </div>
      )}
      <div ref={containerRef} style={{ width: 0, minWidth: '100%', overflowX: 'auto' }} onScroll={() => setHoverIdx(null)}>
        <svg
          width={width}
          height={height}
          style={{ display: 'block', maxWidth: 'none', font, ...typography.tabular }}
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={event => {
            const dx = event.clientX - event.currentTarget.getBoundingClientRect().left
            const idx = Math.floor((dx - leftPad) / stepX)
            setHoverIdx(dx >= leftPad && dx <= width - rightPad && idx >= 0 && idx < categories.length ? idx : null)
          }}
        >
          {leftScale.ticks.map((tick, ti) => (
            <g key={tick}>
              <text x={leftPad - 10} y={yLeft(tick)} dy="0.35em" textAnchor="end" fill={colors.muted} fontSize={11.5}>
                {formatStatNumber(tick)}
              </text>
              <line x1={leftPad} x2={width - rightPad} y1={yLeft(tick)} y2={yLeft(tick)} stroke={colors.border} strokeDasharray={tick === 0 ? undefined : '3 3'} />
              {rightScale && rightScale.ticks[ti] !== undefined && (
                <text x={width - rightPad + 10} y={yRight(rightScale.ticks[ti])} dy="0.35em" textAnchor="start" fill={colors.muted} fontSize={11.5}>
                  {formatStatNumber(rightScale.ticks[ti])}
                </text>
              )}
            </g>
          ))}

          {hoverIdx !== null && (
            <line
              x1={xCenter(hoverIdx)}
              x2={xCenter(hoverIdx)}
              y1={topPad}
              y2={bottom}
              stroke={colors.border}
              strokeDasharray="3 3"
            />
          )}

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
                    className="lens-chart-bar"
                    key={`${idx}-${ci}`}
                    x={xCenter(ci) - barGroupW / 2}
                    y={Math.min(y0, y1)}
                    width={barGroupW}
                    height={Math.abs(y0 - y1)}
                    rx={4}
                    fill={color}
                    opacity={hoverIdx === null || hoverIdx === ci ? 1 : 0.42}
                  />
                )
              }
              const bx = xCenter(ci) - barGroupW / 2 + bi * singleBarW
              return (
                <rect
                  className="lens-chart-bar"
                  key={`${idx}-${ci}`}
                  x={bx}
                  y={Math.min(yLeft(0), yLeft(raw))}
                  width={Math.max(4, singleBarW - (barSeries.length > 1 ? 3 : 0))}
                  height={Math.abs(yLeft(0) - yLeft(raw))}
                  rx={4}
                  fill={color}
                  opacity={hoverIdx === null || hoverIdx === ci ? 1 : 0.42}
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
                  <polyline fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" points={linePath} />
                  {pts.map(p => (
                    <circle
                      className="lens-chart-point"
                      key={p.i}
                      cx={p.x}
                      cy={p.y}
                      r={hoverIdx === p.i ? 5.5 : 3.5}
                      fill={color}
                      stroke={colors.bg}
                      strokeWidth={2}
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
              fill={hoverIdx === i ? colors.text : colors.muted}
              fontSize={12}
              fontWeight={hoverIdx === i ? 500 : 400}
            >
              {cat.length > 10 ? cat.slice(0, 9) + '…' : cat}
            </text>
          ))}
        </svg>
      </div>
      {hoverIdx !== null && categories[hoverIdx] !== undefined && (
        <div
          className="lens-chart-tooltip"
          role="tooltip"
          style={{
            position: 'absolute',
            top: 32,
            left: tooltipX,
            transform: `translateX(-${Math.round((tooltipX / Math.max(1, viewport)) * 100)}%)`,
            width: 'max-content',
            maxWidth: '90%',
            boxSizing: 'border-box',
            pointerEvents: 'none',
            fontSize: 12,
            padding: '8px 12px',
            borderRadius: 8,
            background: colors.bg,
            color: colors.text,
            border: `1px solid ${colors.border}`,
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.08)',
            ...typography.tabular,
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 4, color: colors.text }}>{categories[hoverIdx]}</div>
          {visible.map(({ s, idx }) => {
            const raw = s.values[hoverIdx]
            const valText = typeof raw === 'number' ? formatStatNumber(raw) : '—'
            return (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 7, lineHeight: 1.6 }}>
                <span style={{ width: 7, height: 7, borderRadius: 2, background: palette[idx % palette.length], flexShrink: 0 }} />
                <span style={{ color: colors.muted }}>{s.label ?? `Series ${idx + 1}`}:</span>
                <strong style={{ marginLeft: 'auto', paddingLeft: 8 }}>{valText}{s.axis === 'right' ? unitRight ?? '' : unit ?? ''}</strong>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
