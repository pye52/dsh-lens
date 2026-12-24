import { parseComponentsWithDiagnostics } from '../shared/schema.js'
import {
  BASIC_CATALOG_ID,
  DATA_CATALOG_ID,
  MVP_CATALOG_ID,
  type A2UIComponentNode,
  type A2UIMessage,
} from '../shared/types.js'

const VALID_CATALOGS = new Set([MVP_CATALOG_ID, BASIC_CATALOG_ID, DATA_CATALOG_ID])
const MAX_STREAMED_COMPONENTS = 128

/**
 * Incrementally extracts validated component objects from an in-flight JSONL line
 * (`createSurface` or `updateComponents`) as soon as each `{...}` inside `"components":[`
 * closes — without waiting for the trailing newline.
 */
export class IncrementalLineExtractor {
  private phase: 'header' | 'components' | 'done' | 'aborted' = 'header'
  private envelope: 'createSurface' | 'updateComponents' | null = null
  private surfaceId?: string
  private catalogId?: string
  private root = 'root'
  private emittedCreate = false
  private readonly emittedIds = new Set<string>()
  private buffered: A2UIComponentNode[] = []
  private sawFatal = false
  private totalEmittedCount = 0

  // Incremental header scan state
  private scanPos = 0
  private headerInString = false
  private headerEscaped = false
  private headerDepth = 0
  private pendingString = ''
  private readingString = false
  private lastKeyAtDepth: Record<number, string> = {}
  private awaitingValueForKey: string | null = null
  private awaitingValueDepth = 0

  // Incremental components array scan state
  private compInString = false
  private compEscaped = false
  private objDepth = 0
  private objStart = -1

  get hasEmitted(): boolean {
    return this.emittedIds.size > 0
  }

  get emittedComponentIds(): ReadonlySet<string> {
    return this.emittedIds
  }

  reset(): void {
    this.phase = 'header'
    this.envelope = null
    this.surfaceId = undefined
    this.catalogId = undefined
    this.root = 'root'
    this.emittedCreate = false
    this.emittedIds.clear()
    this.buffered = []
    this.sawFatal = false
    this.totalEmittedCount = 0

    this.scanPos = 0
    this.headerInString = false
    this.headerEscaped = false
    this.headerDepth = 0
    this.pendingString = ''
    this.readingString = false
    this.lastKeyAtDepth = {}
    this.awaitingValueForKey = null
    this.awaitingValueDepth = 0

    this.compInString = false
    this.compEscaped = false
    this.objDepth = 0
    this.objStart = -1
  }

  feed(buffer: string): A2UIMessage[] {
    if (this.phase === 'aborted' || this.phase === 'done') return []

    if (this.phase === 'header') {
      this.scanHeader(buffer)
    }

    if (this.phase === 'components') {
      this.scanComponents(buffer)
    }

    return this.flush()
  }

  private scanHeader(buffer: string): void {
    let i = this.scanPos
    while (i < buffer.length && this.phase === 'header') {
      const ch = buffer[i]

      if (this.headerInString) {
        if (this.headerEscaped) {
          if (this.readingString) this.pendingString += ch
          this.headerEscaped = false
        } else if (ch === '\\') {
          if (this.readingString) this.pendingString += ch
          this.headerEscaped = true
        } else if (ch === '"') {
          this.headerInString = false
          if (this.readingString) {
            this.onHeaderString(this.pendingString)
            this.readingString = false
            this.pendingString = ''
          }
        } else if (this.readingString) {
          this.pendingString += ch
        }
        i++
        continue
      }

      if (this.headerDepth === 0) {
        if (ch === ' ' || ch === '\t' || ch === '\r') {
          i++
          continue
        }
        if (ch === '{') {
          this.headerDepth = 1
          i++
          continue
        }
        this.phase = 'aborted'
        return
      }

      if (ch === '"') {
        this.headerInString = true
        this.headerEscaped = false
        this.readingString = true
        this.pendingString = ''
        i++
        continue
      }

      if (ch === '{') {
        this.headerDepth++
        if (this.headerDepth === 2 && this.awaitingValueDepth === 1) {
          const key = this.awaitingValueForKey
          this.awaitingValueForKey = null
          if (key === 'createSurface' || key === 'updateComponents') {
            this.envelope = key
          } else {
            this.phase = 'aborted'
            return
          }
        }
        i++
        continue
      }

      if (ch === '}') {
        delete this.lastKeyAtDepth[this.headerDepth]
        if (this.awaitingValueDepth === this.headerDepth) {
          this.awaitingValueForKey = null
        }
        this.headerDepth--
        if (this.headerDepth === 0) {
          this.phase = 'done'
          this.scanPos = i + 1
          return
        }
        i++
        continue
      }

      if (ch === ':') {
        const key = this.lastKeyAtDepth[this.headerDepth]
        if (key !== undefined) {
          this.awaitingValueForKey = key
          this.awaitingValueDepth = this.headerDepth
        }
        i++
        continue
      }

      if (ch === '[') {
        if (
          this.envelope !== null &&
          this.headerDepth === 2 &&
          this.awaitingValueDepth === 2 &&
          this.awaitingValueForKey === 'components'
        ) {
          this.awaitingValueForKey = null
          this.phase = 'components'
          this.scanPos = i + 1
          return
        }
        i++
        continue
      }

      if (ch === ',') {
        if (this.awaitingValueDepth === this.headerDepth) {
          this.awaitingValueForKey = null
        }
        i++
        continue
      }

      i++
    }
    this.scanPos = i
  }

  private onHeaderString(raw: string): void {
    let decoded: string
    try {
      decoded = JSON.parse(`"${raw}"`) as string
    } catch {
      decoded = raw
    }

    if (this.awaitingValueForKey !== null && this.awaitingValueDepth === this.headerDepth) {
      const key = this.awaitingValueForKey
      this.awaitingValueForKey = null
      if (this.headerDepth === 2 && this.envelope !== null) {
        if (key === 'surfaceId' && decoded) this.surfaceId = decoded
        else if (key === 'catalogId' && decoded) this.catalogId = decoded
        else if (key === 'root' && decoded) this.root = decoded
      }
      return
    }

    if (this.headerDepth === 1 || this.headerDepth === 2) {
      this.lastKeyAtDepth[this.headerDepth] = decoded
    }
  }

  private scanComponents(buffer: string): void {
    let i = this.scanPos
    while (i < buffer.length && this.phase === 'components') {
      const ch = buffer[i]

      if (this.compInString) {
        if (this.compEscaped) {
          this.compEscaped = false
        } else if (ch === '\\') {
          this.compEscaped = true
        } else if (ch === '"') {
          this.compInString = false
        }
        i++
        continue
      }

      if (ch === '"') {
        this.compInString = true
        this.compEscaped = false
        i++
        continue
      }

      if (this.objDepth === 0) {
        if (ch === '{') {
          this.objStart = i
          this.objDepth = 1
        } else if (ch === ']') {
          this.phase = 'done'
          this.scanPos = i + 1
          return
        }
        i++
        continue
      }

      if (ch === '{') {
        this.objDepth++
      } else if (ch === '}') {
        this.objDepth--
        if (this.objDepth === 0 && this.objStart >= 0) {
          const rawObj = buffer.slice(this.objStart, i + 1)
          this.objStart = -1
          this.handleClosedObject(rawObj)
        }
      }
      i++
    }
    this.scanPos = i
  }

  private handleClosedObject(rawObj: string): void {
    let parsed: unknown
    try {
      parsed = JSON.parse(rawObj)
    } catch {
      return
    }
    const diag = parseComponentsWithDiagnostics([parsed])
    if (diag.fatal) {
      this.sawFatal = true
      this.phase = 'aborted'
      this.buffered = []
      return
    }
    if (diag.components.length === 1 && this.totalEmittedCount + this.buffered.length < MAX_STREAMED_COMPONENTS) {
      const node = diag.components[0]
      if (!this.emittedIds.has(node.id) && !this.buffered.some(c => c.id === node.id)) {
        this.buffered.push(node)
      }
    }
  }

  private flush(): A2UIMessage[] {
    if (this.sawFatal || this.buffered.length === 0) return []
    if (!this.envelope || !this.surfaceId) return []

    if (this.envelope === 'createSurface') {
      if (!this.catalogId || !VALID_CATALOGS.has(this.catalogId)) return []
      if (!this.emittedCreate) {
        const hasRoot = this.buffered.some(c => c.id === this.root)
        if (!hasRoot) return []
        const batch = this.buffered
        this.buffered = []
        this.emittedCreate = true
        for (const node of batch) this.emittedIds.add(node.id)
        this.totalEmittedCount += batch.length
        return [{
          version: '1.0',
          createSurface: {
            surfaceId: this.surfaceId,
            catalogId: this.catalogId,
            root: this.root,
            components: batch,
            dataModel: {},
          },
        }]
      }
    }

    const batch = this.buffered
    this.buffered = []
    for (const node of batch) this.emittedIds.add(node.id)
    this.totalEmittedCount += batch.length
    return [{
      version: '1.0',
      updateComponents: {
        surfaceId: this.surfaceId,
        components: batch,
      },
    }]
  }
}
