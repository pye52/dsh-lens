import { describe, expect, it, vi } from 'vitest'
import { SurfaceStore } from '../src/shared/reducer.js'
import { MVP_CATALOG_ID } from '../src/shared/types.js'

describe('SurfaceStore', () => {
  it('folds createSurface, updateComponents, updateDataModel and notifies scoped path listeners', () => {
    const store = new SurfaceStore('s1')
    const planListener = vi.fn()
    const otherListener = vi.fn()

    store.subscribePath('/plan', planListener)
    store.subscribePath('/unrelated', otherListener)

    store.enqueue([
      {
        createSurface: {
          surfaceId: 's1',
          catalogId: MVP_CATALOG_ID,
          root: 'root',
          components: [{ id: 'root', component: 'Card', children: ['b1'] }],
        },
      },
      {
        updateComponents: {
          surfaceId: 's1',
          components: [{ id: 'b1', component: 'Button', props: { label: 'Apply' } }],
        },
      },
    ])
    store.flushSync()

    expect(store.getSnapshot().rootId).toBe('root')
    expect(store.getSnapshot().components.size).toBe(2)

    planListener.mockClear()
    otherListener.mockClear()

    store.setLocalData('/plan', 'pro')
    expect(store.getPathValue('/plan')).toBe('pro')
    expect(planListener).toHaveBeenCalledTimes(1)
    expect(otherListener).not.toHaveBeenCalled()
  })
})
