import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'

type Point = { label: string; value: number }
type Props = {
  data: Point[]
  kind: 'line' | 'bar'
  colors: { text: string; muted: string; border: string; bg: string }
  palette: string[]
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
    const element = container.current!
    if (element.clientWidth > 0) setViewport(element.clientWidth)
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
        <svg width={width} height={height} style={{ font, display: 'block', maxWidth: 'none' }}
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
          border: '1px solid ' + colors.border,
        }}>{active.label} · <strong>{active.value}</strong></div>
      )}
    </div>
  )
}
