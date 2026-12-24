import { parseUiHintPrefix, stripUiHintPrefix } from '../shared/schema.js'
import type { LensConfig, LensHintType } from '../shared/types.js'

export type GatePhase = 'idle' | 'probing' | 'intercepted' | 'passthrough' | 'settled' | 'fallback'

export interface GateCallbacks {
  onPassText(chunk: string): void
  onInterceptStart(hint: LensHintType): void
  onFallback(fullCleanText: string, reason: string): void
}

/**
 * Intercept-before-release streaming gate with fast-pass and configurable circuit breaker.
 */
export class StreamLensGate {
  private phase: GatePhase = 'idle'
  private probeBuffer = ''
  private capturedText = ''
  private hint: LensHintType = 'auto'
  private timer: ReturnType<typeof setTimeout> | null = null
  private readonly abortController = new AbortController()

  constructor(
    private readonly config: LensConfig,
    private readonly callbacks: GateCallbacks,
  ) {}

  get currentPhase(): GatePhase {
    return this.phase
  }

  get signal(): AbortSignal {
    return this.abortController.signal
  }

  get detectedHint(): LensHintType {
    return this.hint
  }

  get fullText(): string {
    return stripUiHintPrefix(this.capturedText)
  }

  /** Intermediate tool-call steps always bypass the UI gate immediately. */
  onToolCall(): void {
    if (this.phase === 'intercepted') this.triggerFallback('tool_call')
    if (this.phase === 'idle' || this.phase === 'probing') {
      this.releaseToPassthrough()
    }
  }

  onTextDelta(delta: string): void {
    if (!this.config.enabled) {
      this.callbacks.onPassText(delta)
      return
    }

    if (this.phase === 'passthrough' || this.phase === 'fallback') {
      this.callbacks.onPassText(delta)
      return
    }

    if (this.phase === 'intercepted') {
      this.capturedText += delta
      return
    }

    if (this.phase === 'idle') {
      this.phase = 'probing'
    }

    this.probeBuffer += delta
    const trimmed = this.probeBuffer.trimStart()

    // Fast-pass on the very first non-whitespace character if it cannot be <!--ui:...-->
    if (trimmed.length > 0 && trimmed[0] !== '<') {
      this.releaseToPassthrough()
      return
    }

    const parsed = parseUiHintPrefix(this.probeBuffer)
    if (parsed) {
      this.intercept(this.probeBuffer, parsed.hint)
      return
    }

    if (this.probeBuffer.length >= this.config.probeMaxChars) {
      this.releaseToPassthrough()
    }
  }

  intercept(text: string, hint: LensHintType = 'auto'): void {
    this.phase = 'intercepted'
    this.hint = hint
    this.capturedText = text
    this.probeBuffer = ''
    this.callbacks.onInterceptStart(hint)
  }

  markSettled(): void {
    this.clearTimer()
    if (this.phase === 'intercepted') {
      this.phase = 'settled'
    }
  }

  triggerFallback(reason: string): void {
    this.clearTimer()
    if (this.phase !== 'intercepted' && this.phase !== 'probing') return
    this.phase = 'fallback'
    this.abortController.abort(reason)
    const fallbackText = stripUiHintPrefix(this.probeBuffer + this.capturedText)
    this.probeBuffer = ''
    this.callbacks.onFallback(fallbackText, reason)
  }

  dispose(): void {
    this.clearTimer()
    this.abortController.abort('disposed')
  }

  private releaseToPassthrough(): void {
    this.clearTimer()
    this.phase = 'passthrough'
    if (this.probeBuffer.length > 0) {
      this.callbacks.onPassText(this.probeBuffer)
      this.probeBuffer = ''
    }
  }

  startRequestTimeout(): void {
    this.clearTimer()
    this.timer = setTimeout(() => {
      this.triggerFallback(`sidecar_timeout_${this.config.fallbackTimeoutMs}ms`)
    }, this.config.fallbackTimeoutMs)
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }
}
