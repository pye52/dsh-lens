import type { Context } from '@deepseek-ai/cordis'
import type { StreamChunk } from '@deepseek-ai/dsh-llm'

export const DEBUG = false

const outcomes = new Set([
  'sidecar_declined_render', 'sidecar_no_text', 'sidecar_invalid_json', 'sidecar_missing_meta',
  'sidecar_missing_surface', 'sidecar_output_truncated', 'multiple_surfaces',
  'superseded', 'disposed', 'invalid_surface_components', 'unknown_surface',
  'missing_surface_root', 'update_only',
])

export function startDiagnostics(
  logger: Context['logger'],
  signal: AbortSignal,
  provider: string,
  model: string,
  turn: number,
  step: number,
) {
  const start = Date.now()
  let first: number | undefined
  let reasoning: number | undefined
  let text: number | undefined
  let meta: number | undefined
  let surface: number | undefined
  let last: number | undefined
  let reasoningChars = 0
  let textChars = 0
  let finish = '-'
  let invalidJsonLines = 0
  let jsonLines = 0
  let surfaceMessages = 0

  function report(result: string) {
    if (!DEBUG && (result === 'settled' || result === 'sidecar_declined_render' ||
        result === 'disposed' || result === 'superseded')) return
    const elapsed = Date.now() - start
    const route = [provider, model].map(id => /^[\w./:-]{1,96}$/.test(id) ? id : '-').join('/')
    const message = [
      `dsh-lens ${route} turn=${turn}.${step} result=${result} finish=${finish}`,
      `start=${new Date(start).toISOString()} ms=${elapsed}`,
      `first=${first ?? '-'} reasoning=${reasoning ?? '-'} text=${text ?? '-'}`,
      `meta=${meta ?? '-'} surface=${surface ?? '-'} last=${last ?? '-'}`,
      `invalidJsonLines=${invalidJsonLines} jsonLines=${jsonLines} surfaceMessages=${surfaceMessages}`,
      `reasoningChars=${reasoningChars} textChars=${textChars}`,
    ].join(' ')
    if (result === 'settled') logger.info(message)
    else logger.warn(message)
  }

  // An unresponsive adapter may never return control to the pipeline.
  function onAbort() {
    const reason = signal.reason
    const known = typeof reason === 'string' &&
      (outcomes.has(reason) || /^sidecar_timeout_\d+ms$/.test(reason))
    report(known ? reason : 'error')
  }
  signal.addEventListener('abort', onAbort, { once: true })

  return {
    record(chunk: StreamChunk) {
      last = Date.now() - start
      first ??= last
      if (chunk.type === 'reasoning-delta') {
        reasoning ??= last
        reasoningChars += chunk.text.length
      } else if (chunk.type === 'text-delta') {
        text ??= last
        textChars += chunk.text.length
      } else if (chunk.type === 'finish') {
        const { reason } = chunk
        finish = reason.kind
        if (reason.kind === 'error' || reason.kind === 'aborted') {
          const { code, status } = reason.failure
          if (/^[A-Z0-9_]{1,48}$/.test(code)) finish += ` code=${code}`
          if (status !== undefined) finish += ` status=${status}`
        }
      }
    },
    jsonLine(valid: boolean) {
      if (valid) jsonLines++
      else invalidJsonLines++
    },
    emptyReason() {
      if (finish === 'max-tokens') return 'sidecar_output_truncated'
      if (!textChars) return 'sidecar_no_text'
      if (invalidJsonLines && (!jsonLines || meta !== undefined)) return 'sidecar_invalid_json'
      if (meta === undefined) return 'sidecar_missing_meta'
      return 'sidecar_missing_surface'
    },
    parsed(kind: 'meta' | 'a2ui') {
      if (kind === 'meta') meta ??= Date.now() - start
      else {
        surface ??= Date.now() - start
        surfaceMessages++
      }
    },
    failed(error: unknown) {
      if (signal.aborted || !(error instanceof Error)) return
      if (finish === '-') finish = error instanceof TypeError ? 'TypeError' : 'exception'
      if (outcomes.has(error.message)) finish = error.message
      if ('code' in error && typeof error.code === 'string' && /^[A-Z0-9_]{1,48}$/.test(error.code)) {
        finish += ` code=${error.code}`
      }
    },
    settled() {
      signal.removeEventListener('abort', onAbort)
      report('settled')
    },
  }
}
