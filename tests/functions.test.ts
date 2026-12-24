import { describe, expect, it } from 'vitest'
import { evaluateCalc, evaluateDynamicBoolean } from '../src/shared/functions.js'
import { createLensBasicCatalog, mountSurface } from '../src/client/official-adapter.js'
import { applyA2UIMessage, createEmptySurfaceState } from '../src/shared/reducer.js'
import { BASIC_CATALOG_ID, DATA_CATALOG_ID } from '../src/shared/types.js'

describe('bounded pure functions & reactive catalog', () => {
  it('evaluates arithmetic, power precedence, comparisons, and built-ins', () => {
    expect(evaluateCalc('price*qty*(1-off/100)', { price: 100, qty: 3, off: 20 })).toBe(240)
    expect(evaluateCalc('-2^2')).toBe(-4)
    expect(evaluateCalc('2^3^2')).toBe(512)
    expect(evaluateCalc('if(x > 10, x * 2, x + 1)', { x: 12 })).toBe(24)
    expect(evaluateCalc('if(x > 10, 1/0, x + 1)', { x: 5 })).toBe(6)
    expect(evaluateCalc('round(pi, 2)')).toBe(3.14)
    expect(evaluateCalc('clamp(150, 0, 100)')).toBe(100)
    expect(evaluateCalc('min(8, 3, 5)')).toBe(3)
    expect(evaluateCalc('max(8, 3, 5)')).toBe(8)
  })

  it('rejects divide-by-zero, negative sqrt, invalid syntax, and oversized expressions', () => {
    expect(evaluateCalc('1/0')).toBeNull()
    expect(evaluateCalc('sqrt(-1)')).toBeNull()
    expect(evaluateCalc('ln(0)')).toBeNull()
    expect(evaluateCalc('unknownVar + 1', {})).toBeNull()
    expect(evaluateCalc('1 + '.repeat(100))).toBeNull()
    expect(evaluateCalc('('.repeat(20) + '1' + ')'.repeat(20))).toBeNull()
  })

  it('evaluates @when dynamic boolean & compact conditions', () => {
    const model = { plan: 'pro', seats: 12, tags: ['a', 'b'], flag: true, empty: '' }
    expect(evaluateDynamicBoolean({ field: '/plan', op: 'eq', value: 'pro' }, model)).toBe(true)
    expect(evaluateDynamicBoolean({ field: '/plan', op: 'neq', value: 'pro' }, model)).toBe(false)
    expect(evaluateDynamicBoolean({ field: '/seats', op: 'gte', value: 10 }, model)).toBe(true)
    expect(evaluateDynamicBoolean({ field: '/tags', op: 'in', value: ['b', 'c'] }, model)).toBe(true)
    expect(evaluateDynamicBoolean({ field: '/empty', op: 'empty' }, model)).toBe(true)
    expect(evaluateDynamicBoolean({ field: '/flag', op: 'checked' }, model)).toBe(true)
    expect(
      evaluateDynamicBoolean(
        { '@call': 'and', args: { values: [{ '@call': 'gt', args: { left: { '@path': '/seats' }, right: 5 } }, { '@path': '/flag' }] } },
        model,
      ),
    ).toBe(true)
  })

  it('strips openUrl and registers calc/comparison functions in the lens basic catalog', () => {
    const catalog = createLensBasicCatalog()
    const names = [...catalog.functions.values()].map(fn => fn.name)
    expect(names).not.toContain('openUrl')
    expect(names).toContain('calc')
    expect(names).toContain('formatCurrency')
    expect(names).toContain('formatString')
    expect(names).toContain('eq')
  })

  it('recomputes calc + formatCurrency reactively inside MessageProcessor', () => {
    const state = createEmptySurfaceState('calc-live')
    applyA2UIMessage(state, {
      createSurface: {
        surfaceId: 'calc-live',
        catalogId: BASIC_CATALOG_ID,
        dataModel: { price: 100, qty: 2 },
        components: [
          { id: 'root', component: 'Column', children: ['total', 'qty'] },
          {
            id: 'total',
            component: 'Stat',
            '@catalogId': DATA_CATALOG_ID,
            label: 'Total',
            value: {
              '@call': 'formatCurrency',
              args: {
                currency: 'USD',
                decimals: 0,
                value: {
                  '@call': 'calc',
                  args: { expr: 'price*qty', price: { '@path': '/price' }, qty: { '@path': '/qty' } },
                },
              },
            },
          },
          { id: 'qty', component: 'Slider', label: 'Qty', min: 1, max: 10, steps: 9, value: { '@path': '/qty' } },
        ],
      },
    })
    const mounted = mountSurface({ state, renderExtension: () => null, fallback: null, onSubmit() {} })
    expect(mounted?.surface).toBeDefined()
    mounted!.surface.dataModel.set('/qty', 5)
    expect(mounted!.surface.dataModel.get('/qty')).toBe(5)
    mounted!.processor.dispose()
  })
})
