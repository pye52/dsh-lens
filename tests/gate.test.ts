import { afterEach, describe, expect, it, vi } from 'vitest'
import { StreamLensGate } from '../src/runtime/gate.js'
import { DEFAULT_LENS_CONFIG } from '../src/shared/types.js'

afterEach(() => {
  vi.useRealTimers()
})

describe('StreamLensGate', () => {
  it('fast-passes immediately when first non-whitespace char is not <', () => {
    const passed: string[] = []
    const onInterceptStart = vi.fn()
    const onFallback = vi.fn()
    const gate = new StreamLensGate(DEFAULT_LENS_CONFIG, {
      onPassText: (chunk) => passed.push(chunk),
      onInterceptStart,
      onFallback,
    })

    gate.onTextDelta('  Hello')
    gate.onTextDelta(' world')

    expect(gate.currentPhase).toBe('passthrough')
    expect(passed).toEqual(['  Hello', ' world'])
    expect(onInterceptStart).not.toHaveBeenCalled()
    expect(onFallback).not.toHaveBeenCalled()
  })

  it('intercepts <!--ui:table--> across fragmented chunks and strips prefix', () => {
    const passed: string[] = []
    const onInterceptStart = vi.fn()
    const gate = new StreamLensGate(DEFAULT_LENS_CONFIG, {
      onPassText: (chunk) => passed.push(chunk),
      onInterceptStart,
      onFallback: vi.fn(),
    })

    gate.onTextDelta('<!--')
    gate.onTextDelta('ui:table')
    gate.onTextDelta('-->\nRow 1')
    gate.onTextDelta('\nRow 2')

    expect(gate.currentPhase).toBe('intercepted')
    expect(gate.detectedHint).toBe('table')
    expect(gate.fullText).toBe('Row 1\nRow 2')
    expect(passed).toEqual([])
    expect(onInterceptStart).toHaveBeenCalledWith('table')
    gate.dispose()
  })

  it('bypasses immediately on intermediate tool calls', () => {
    const passed: string[] = []
    const gate = new StreamLensGate(DEFAULT_LENS_CONFIG, {
      onPassText: (chunk) => passed.push(chunk),
      onInterceptStart: vi.fn(),
      onFallback: vi.fn(),
    })

    gate.onTextDelta('<!--')
    gate.onToolCall()
    gate.onTextDelta('more')

    expect(gate.currentPhase).toBe('passthrough')
    expect(passed).toEqual(['<!--', 'more'])
  })

  it('gives the UI request the full default timeout after the main reply finishes', () => {
    vi.useFakeTimers()
    const onFallback = vi.fn()
    const gate = new StreamLensGate(
      DEFAULT_LENS_CONFIG,
      {
        onPassText: vi.fn(),
        onInterceptStart: vi.fn(),
        onFallback,
      },
    )

    gate.onTextDelta('<!--ui:cards-->\nCard content here')
    expect(gate.currentPhase).toBe('intercepted')

    vi.advanceTimersByTime(75_000)
    expect(onFallback).not.toHaveBeenCalled()
    gate.startRequestTimeout()
    vi.advanceTimersByTime(119_999)
    expect(onFallback).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)

    expect(gate.currentPhase).toBe('fallback')
    expect(gate.signal.aborted).toBe(true)
    expect(onFallback).toHaveBeenCalledWith('Card content here', 'sidecar_timeout_120000ms')
  })
})
