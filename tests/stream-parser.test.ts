import { describe, expect, it } from 'vitest'
import { IncrementalLineExtractor } from '../src/runtime/stream-parser.js'
import { BASIC_CATALOG_ID } from '../src/shared/types.js'

describe('IncrementalLineExtractor', () => {
  it('emits createSurface on root and updateComponents for subsequent objects before newline', () => {
    const line = JSON.stringify({
      createSurface: {
        surfaceId: 'stream_1',
        catalogId: BASIC_CATALOG_ID,
        components: [
          { id: 'root', component: 'Column', children: ['t1', 't2', 't3'] },
          { id: 't1', component: 'Text', text: 'First {"quoted": "ok"}' },
          { id: 't2', component: 'Text', text: 'Second with \\"quote\\"' },
          { id: 't3', component: 'Text', text: 'Third' },
        ],
        dataModel: { title: 'Hello' },
      },
    })

    const extractor = new IncrementalLineExtractor()
    const emitted = []
    let buf = ''
    for (const ch of line) {
      buf += ch
      emitted.push(...extractor.feed(buf))
    }

    expect(emitted.length).toBeGreaterThanOrEqual(4)
    expect(emitted[0]).toMatchObject({
      createSurface: {
        surfaceId: 'stream_1',
        root: 'root',
        components: [{ id: 'root' }],
      },
    })
    expect(emitted[1]).toMatchObject({
      updateComponents: {
        surfaceId: 'stream_1',
        components: [{ id: 't1', text: 'First {"quoted": "ok"}' }],
      },
    })
    expect(emitted[2]).toMatchObject({
      updateComponents: {
        surfaceId: 'stream_1',
        components: [{ id: 't2', text: 'Second with \\"quote\\"' }],
      },
    })
    expect(emitted[3]).toMatchObject({
      updateComponents: {
        surfaceId: 'stream_1',
        components: [{ id: 't3' }],
      },
    })
    expect(extractor.hasEmitted).toBe(true)
    expect([...extractor.emittedComponentIds]).toEqual(['root', 't1', 't2', 't3'])
  })

  it('buffers components until root arrives on createSurface', () => {
    const line = JSON.stringify({
      createSurface: {
        surfaceId: 'late_root',
        catalogId: BASIC_CATALOG_ID,
        components: [
          { id: 'child_a', component: 'Text', text: 'before root' },
          { id: 'root', component: 'Column', children: ['child_a'] },
        ],
        dataModel: {},
      },
    })

    const extractor = new IncrementalLineExtractor()
    const rootPos = line.indexOf('"id":"root"')
    expect(extractor.feed(line.slice(0, rootPos))).toEqual([])
    expect(extractor.hasEmitted).toBe(false)

    const emitted = extractor.feed(line)
    expect(emitted).toHaveLength(1)
    expect(emitted[0]).toMatchObject({
      createSurface: {
        surfaceId: 'late_root',
        components: [{ id: 'child_a' }, { id: 'root' }],
      },
    })
  })

  it('aborts cleanly on fatal component validation errors', () => {
    const line = JSON.stringify({
      createSurface: {
        surfaceId: 'fatal_s',
        catalogId: BASIC_CATALOG_ID,
        components: [
          { id: 'pw', component: 'TextField', variant: 'obscured', label: 'Password', value: { '@path': '/pw' } },
          { id: 'root', component: 'Column', children: ['pw'] },
        ],
      },
    })

    const extractor = new IncrementalLineExtractor()
    expect(extractor.feed(line)).toEqual([])
    expect(extractor.hasEmitted).toBe(false)
  })

  it('ignores meta, updateDataModel, and deleteSurface lines', () => {
    const extractor = new IncrementalLineExtractor()
    expect(extractor.feed('{"type":"meta","shouldRender":true}')).toEqual([])
    extractor.reset()
    expect(extractor.feed('{"updateDataModel":{"surfaceId":"s","path":"/x","value":1}}')).toEqual([])
    extractor.reset()
    expect(extractor.feed('{"deleteSurface":{"surfaceId":"s"}}')).toEqual([])
  })
})
