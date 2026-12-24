import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { chartLayout, MultiSeriesChart } from '../src/client/cartesian.js'

describe('图表布局', () => {
  for (const kind of ['line', 'bar'] as const) {
    for (const count of [1, 7, 30, 90]) {
      it(kind + ' ' + count + ' 个数据点的首尾日期可读', () => {
        const data = Array.from({ length: count }, (_, i) => ({ label: '12-' + (i + 1), value: i - 2 }))
        const measure = (label: string) => label.length * 8
        for (const viewport of [320, 840, 1200]) {
          const layout = chartLayout(data, kind, viewport, measure)
          expect(layout.width).toBeGreaterThanOrEqual(viewport)
          expect(layout.shown[0]).toBe(data[0].label)
          expect(layout.shown.at(-1)).toBe(data.at(-1)?.label)
          let right = layout.left
          layout.shown.forEach((label, i) => {
            if (!label) return
            const half = measure(label) / 2
            expect(layout.x(i) - half).toBeGreaterThanOrEqual(right)
            right = layout.x(i) + half
          })
          expect(right).toBeLessThanOrEqual(layout.width)
          expect(layout.ticks[0]).toBeLessThanOrEqual(-2)
          expect(layout.ticks.at(-1)).toBeGreaterThanOrEqual(count - 3)
          if (kind === 'line' && count === 30 && viewport === 840) expect(layout.width).toBe(viewport)
          if (count === 90) expect(layout.width).toBeGreaterThan(viewport)
        }
      })
    }
  }

  it('MultiSeriesChart renders 1:1 pixel SVG without stretched viewBox', () => {
    const html = renderToStaticMarkup(createElement(MultiSeriesChart, {
      categories: ['Q1', 'Q2', 'Q3', 'Q4'],
      series: [
        { label: '营收', values: [1280, 1460, 1720, 2310], kind: 'bar' },
        { label: '毛利率', values: [42.5, 45.8, 47.2, 44.3], kind: 'line', axis: 'right' },
      ],
      kind: 'bar',
      unit: '万元',
      unitRight: '%',
      colors: { text: '#111', muted: '#777', border: '#eee', bg: '#fff' },
      palette: ['#ff6b35', '#0d9488'],
    }))
    expect(html).not.toContain('viewBox="0 0 420 250"')
    expect(html).toContain('width="640"')
    expect(html).toContain('width:0;min-width:100%;overflow-x:auto')
    expect(html).toContain('class="lens-chart-bar"')
    expect(html).toContain('class="lens-chart-point"')
  })
})
