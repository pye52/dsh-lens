import { createFunctionImplementation, type FunctionImplementation } from '@a2ui/web_core/v1_0'
import { z } from 'zod'
import type { A2UIComponentNode } from './types.js'

const MAX_EXPR_LENGTH = 256
const MAX_TOKENS = 128
const MAX_DEPTH = 16

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; name: string }
  | { type: 'op'; op: string }
  | { type: 'paren'; ch: '(' | ')' }
  | { type: 'comma' }
  | { type: 'eof' }

function tokenize(expr: string): Token[] | null {
  const tokens: Token[] = []
  let i = 0
  while (i < expr.length) {
    if (tokens.length >= MAX_TOKENS) return null
    const ch = expr[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (/[0-9.]/.test(ch)) {
      const start = i
      let dots = 0
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        if (expr[i] === '.') dots++
        i++
      }
      if (dots > 1) return null
      const raw = expr.slice(start, i)
      const num = Number(raw)
      if (!Number.isFinite(num)) return null
      tokens.push({ type: 'number', value: num })
      continue
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) i++
      tokens.push({ type: 'ident', name: expr.slice(start, i) })
      continue
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', ch })
      i++
      continue
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' })
      i++
      continue
    }
    const two = expr.slice(i, i + 2)
    if (two === '<=' || two === '>=' || two === '==' || two === '!=') {
      tokens.push({ type: 'op', op: two })
      i += 2
      continue
    }
    if ('+-*/%^<>'.includes(ch)) {
      tokens.push({ type: 'op', op: ch })
      i++
      continue
    }
    return null
  }
  tokens.push({ type: 'eof' })
  return tokens
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return null
    const parsed = Number(trimmed)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function callBuiltin(name: string, args: number[]): number | null {
  switch (name) {
    case 'abs': return args.length === 1 ? Math.abs(args[0]) : null
    case 'floor': return args.length === 1 ? Math.floor(args[0]) : null
    case 'ceil': return args.length === 1 ? Math.ceil(args[0]) : null
    case 'sign': return args.length === 1 ? Math.sign(args[0]) : null
    case 'sqrt': return args.length === 1 && args[0] >= 0 ? Math.sqrt(args[0]) : null
    case 'exp': return args.length === 1 ? Math.exp(args[0]) : null
    case 'ln': return args.length === 1 && args[0] > 0 ? Math.log(args[0]) : null
    case 'log': return args.length === 1 && args[0] > 0 ? Math.log10(args[0]) : null
    case 'sin': return args.length === 1 ? Math.sin(args[0]) : null
    case 'cos': return args.length === 1 ? Math.cos(args[0]) : null
    case 'tan': return args.length === 1 ? Math.tan(args[0]) : null
    case 'pow': return args.length === 2 ? Math.pow(args[0], args[1]) : null
    case 'min': return args.length >= 2 && args.length <= 8 ? Math.min(...args) : null
    case 'max': return args.length >= 2 && args.length <= 8 ? Math.max(...args) : null
    case 'clamp': {
      if (args.length !== 3) return null
      const [x, lo, hi] = args
      return lo > hi ? null : Math.min(Math.max(x, lo), hi)
    }
    case 'round': {
      if (args.length === 1) return Math.round(args[0])
      if (args.length === 2 && Number.isInteger(args[1]) && args[1] >= 0 && args[1] <= 8) {
        const factor = 10 ** args[1]
        return Math.round(args[0] * factor) / factor
      }
      return null
    }
    default: return null
  }
}

/**
 * Safely evaluates a bounded mathematical and comparison expression without eval/Function.
 * Returns null for syntax errors, limit violations, or non-finite results (NaN/Infinity).
 */
export function evaluateCalc(expr: string, scope: Record<string, unknown> = {}): number | null {
  if (typeof expr !== 'string' || !expr.trim() || expr.length > MAX_EXPR_LENGTH) return null
  const tokens = tokenize(expr)
  if (!tokens) return null

  let pos = 0
  const peek = () => tokens[pos]
  const consume = () => tokens[pos++]

  const parseComparison = (depth: number): number | null => {
    if (depth > MAX_DEPTH) return null
    const left = parseAddSub(depth + 1)
    if (left === null) return null
    const tok = peek()
    if (tok.type === 'op' && ['<', '<=', '>', '>=', '==', '!='].includes(tok.op)) {
      consume()
      const right = parseAddSub(depth + 1)
      if (right === null) return null
      switch (tok.op) {
        case '<': return left < right ? 1 : 0
        case '<=': return left <= right ? 1 : 0
        case '>': return left > right ? 1 : 0
        case '>=': return left >= right ? 1 : 0
        case '==': return left === right ? 1 : 0
        case '!=': return left !== right ? 1 : 0
      }
    }
    return left
  }

  const parseAddSub = (depth: number): number | null => {
    if (depth > MAX_DEPTH) return null
    let left = parseMulDiv(depth + 1)
    if (left === null) return null
    while (true) {
      const tok = peek()
      if (tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
        consume()
        const right = parseMulDiv(depth + 1)
        if (right === null) return null
        left = tok.op === '+' ? left + right : left - right
      } else break
    }
    return Number.isFinite(left) ? left : null
  }

  const parseMulDiv = (depth: number): number | null => {
    if (depth > MAX_DEPTH) return null
    let left = parseUnary(depth + 1)
    if (left === null) return null
    while (true) {
      const tok = peek()
      if (tok.type === 'op' && (tok.op === '*' || tok.op === '/' || tok.op === '%')) {
        consume()
        const right = parseUnary(depth + 1)
        if (right === null) return null
        if ((tok.op === '/' || tok.op === '%') && right === 0) return null
        left = tok.op === '*' ? left * right : tok.op === '/' ? left / right : left % right
      } else break
    }
    return Number.isFinite(left) ? left : null
  }

  const parseUnary = (depth: number): number | null => {
    if (depth > MAX_DEPTH) return null
    const tok = peek()
    if (tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
      consume()
      const val = parseUnary(depth + 1)
      if (val === null) return null
      return tok.op === '-' ? -val : val
    }
    return parsePower(depth + 1)
  }

  const parsePower = (depth: number): number | null => {
    if (depth > MAX_DEPTH) return null
    const base = parsePrimary(depth + 1)
    if (base === null) return null
    const tok = peek()
    if (tok.type === 'op' && tok.op === '^') {
      consume()
      const exp = parseUnary(depth + 1)
      if (exp === null) return null
      const res = Math.pow(base, exp)
      return Number.isFinite(res) ? res : null
    }
    return base
  }

  const skipExpr = (depth: number): boolean => {
    if (depth > MAX_DEPTH) return false
    let parenDepth = 0
    while (true) {
      const tok = peek()
      if (tok.type === 'eof') return parenDepth === 0
      if (tok.type === 'paren' && tok.ch === '(') parenDepth++
      else if (tok.type === 'paren' && tok.ch === ')') {
        if (parenDepth === 0) return true
        parenDepth--
      } else if (tok.type === 'comma' && parenDepth === 0) {
        return true
      }
      consume()
    }
  }

  const parsePrimary = (depth: number): number | null => {
    if (depth > MAX_DEPTH) return null
    const tok = consume()
    if (tok.type === 'number') return tok.value
    if (tok.type === 'paren' && tok.ch === '(') {
      const inner = parseComparison(depth + 1)
      const close = consume()
      if (inner === null || close.type !== 'paren' || close.ch !== ')') return null
      return inner
    }
    if (tok.type === 'ident') {
      if (peek().type === 'paren' && (peek() as { type: 'paren'; ch: '(' | ')' }).ch === '(') {
        consume() // '('
        if (tok.name === 'if') {
          const cond = parseComparison(depth + 1)
          if (cond === null || consume().type !== 'comma') return null
          let result: number | null
          if (cond !== 0) {
            result = parseComparison(depth + 1)
            if (consume().type !== 'comma') return null
            if (!skipExpr(depth + 1)) return null
          } else {
            if (!skipExpr(depth + 1)) return null
            if (consume().type !== 'comma') return null
            result = parseComparison(depth + 1)
          }
          const close = consume()
          if (close.type !== 'paren' || close.ch !== ')') return null
          return result !== null && Number.isFinite(result) ? result : null
        }

        const args: number[] = []
        if (!(peek().type === 'paren' && (peek() as { type: 'paren'; ch: '(' | ')' }).ch === ')')) {
          while (true) {
            const val = parseComparison(depth + 1)
            if (val === null) return null
            args.push(val)
            if (args.length > 8) return null
            const next = peek()
            if (next.type === 'comma') {
              consume()
              continue
            }
            break
          }
        }
        const close = consume()
        if (close.type !== 'paren' || close.ch !== ')') return null
        const res = callBuiltin(tok.name, args)
        return res !== null && Number.isFinite(res) ? res : null
      }
      if (tok.name === 'pi') return Math.PI
      if (tok.name === 'e') return Math.E
      if (tok.name === 'true') return 1
      if (tok.name === 'false') return 0
      if (Object.prototype.hasOwnProperty.call(scope, tok.name)) {
        return toFiniteNumber(scope[tok.name])
      }
      return null
    }
    return null
  }

  const value = parseComparison(0)
  if (value === null || peek().type !== 'eof') return null
  if (!Number.isFinite(value)) return null
  const cleaned = Number(value.toPrecision(12))
  return Object.is(cleaned, -0) ? 0 : cleaned
}

function isValueEmpty(value: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof value === 'string') return value.trim().length === 0
  if (Array.isArray(value)) return value.length === 0
  return false
}

function compareValues(left: unknown, right: unknown): number | null {
  const ln = toFiniteNumber(left)
  const rn = toFiniteNumber(right)
  if (ln !== null && rn !== null) return ln < rn ? -1 : ln > rn ? 1 : 0
  return null
}

export const CalcImplementation = createFunctionImplementation(
  {
    name: 'calc',
    returnType: 'any',
    description: 'Evaluates a bounded mathematical/comparison expression over named arguments.',
    schema: z.object({ expr: z.string().max(MAX_EXPR_LENGTH) }).passthrough(),
  },
  (args) => {
    const { expr, ...scope } = args
    return evaluateCalc(expr, scope)
  },
)

const binaryAnySchema = z.object({ left: z.unknown(), right: z.unknown() }).strict()

export const EqImplementation = createFunctionImplementation(
  { name: 'eq', returnType: 'boolean', schema: binaryAnySchema },
  ({ left, right }) => left === right || String(left ?? '') === String(right ?? ''),
)

export const NeqImplementation = createFunctionImplementation(
  { name: 'neq', returnType: 'boolean', schema: binaryAnySchema },
  ({ left, right }) => !(left === right || String(left ?? '') === String(right ?? '')),
)

export const GtImplementation = createFunctionImplementation(
  { name: 'gt', returnType: 'boolean', schema: binaryAnySchema },
  ({ left, right }) => (compareValues(left, right) ?? NaN) > 0,
)

export const GteImplementation = createFunctionImplementation(
  { name: 'gte', returnType: 'boolean', schema: binaryAnySchema },
  ({ left, right }) => (compareValues(left, right) ?? NaN) >= 0,
)

export const LtImplementation = createFunctionImplementation(
  { name: 'lt', returnType: 'boolean', schema: binaryAnySchema },
  ({ left, right }) => (compareValues(left, right) ?? NaN) < 0,
)

export const LteImplementation = createFunctionImplementation(
  { name: 'lte', returnType: 'boolean', schema: binaryAnySchema },
  ({ left, right }) => (compareValues(left, right) ?? NaN) <= 0,
)

export const InListImplementation = createFunctionImplementation(
  {
    name: 'inList',
    returnType: 'boolean',
    schema: z.object({ value: z.unknown(), list: z.array(z.unknown()) }).strict(),
  },
  ({ value, list }) => {
    if (Array.isArray(value)) return value.some(v => list.includes(v))
    return list.includes(value)
  },
)

export const IsEmptyImplementation = createFunctionImplementation(
  { name: 'isEmpty', returnType: 'boolean', schema: z.object({ value: z.unknown() }).strict() },
  ({ value }) => isValueEmpty(value),
)

export const NotEmptyImplementation = createFunctionImplementation(
  { name: 'notEmpty', returnType: 'boolean', schema: z.object({ value: z.unknown() }).strict() },
  ({ value }) => !isValueEmpty(value),
)

export const LENS_CUSTOM_FUNCTIONS: FunctionImplementation[] = [
  CalcImplementation,
  EqImplementation,
  NeqImplementation,
  GtImplementation,
  GteImplementation,
  LtImplementation,
  LteImplementation,
  InListImplementation,
  IsEmptyImplementation,
  NotEmptyImplementation,
]

function resolvePointer(root: unknown, pointer: string): unknown {
  if (!pointer || pointer === '/') return root
  const tokens = pointer.replace(/^\//, '').split('/').map(t => t.replace(/~1/g, '/').replace(/~0/g, '~'))
  let cur: unknown = root
  for (const token of tokens) {
    if (Array.isArray(cur)) {
      const idx = Number(token)
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) return undefined
      cur = cur[idx]
    } else if (cur && typeof cur === 'object') {
      cur = (cur as Record<string, unknown>)[token]
    } else return undefined
  }
  return cur
}

export function resolveDynamicValue(expr: unknown, dataModel: Record<string, unknown>, depth = 0): unknown {
  if (depth > MAX_DEPTH || expr === null || expr === undefined) return expr
  if (typeof expr !== 'object') return expr
  if (Array.isArray(expr)) return expr.map(item => resolveDynamicValue(item, dataModel, depth + 1))
  const rec = expr as Record<string, unknown>
  if (typeof rec['@path'] === 'string' && rec['@path'].startsWith('/')) {
    return resolvePointer(dataModel, rec['@path'])
  }
  if (typeof rec['@call'] === 'string' && rec.args && typeof rec.args === 'object') {
    const rawArgs = rec.args as Record<string, unknown>
    const resolved: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(rawArgs)) {
      resolved[k] = resolveDynamicValue(v, dataModel, depth + 1)
    }
    switch (rec['@call']) {
      case 'and': return Array.isArray(resolved.values) && resolved.values.every(Boolean)
      case 'or': return Array.isArray(resolved.values) && resolved.values.some(Boolean)
      case 'not': return !resolved.value
      case 'eq': return resolved.left === resolved.right || String(resolved.left ?? '') === String(resolved.right ?? '')
      case 'neq': return !(resolved.left === resolved.right || String(resolved.left ?? '') === String(resolved.right ?? ''))
      case 'gt': return (compareValues(resolved.left, resolved.right) ?? NaN) > 0
      case 'gte': return (compareValues(resolved.left, resolved.right) ?? NaN) >= 0
      case 'lt': return (compareValues(resolved.left, resolved.right) ?? NaN) < 0
      case 'lte': return (compareValues(resolved.left, resolved.right) ?? NaN) <= 0
      case 'inList':
      case 'in': {
        const list = Array.isArray(resolved.list) ? resolved.list : []
        return Array.isArray(resolved.value) ? resolved.value.some(v => list.includes(v)) : list.includes(resolved.value)
      }
      case 'isEmpty': return isValueEmpty(resolved.value)
      case 'notEmpty': return !isValueEmpty(resolved.value)
      case 'calc': {
        const { expr: calcExpr, ...scope } = resolved
        return typeof calcExpr === 'string' ? evaluateCalc(calcExpr, scope) : null
      }
      case 'formatNumber': {
        const num = toFiniteNumber(resolved.value)
        if (num === null) return null
        const decimals = typeof resolved.decimals === 'number' && Number.isInteger(resolved.decimals) && resolved.decimals >= 0 && resolved.decimals <= 8
          ? resolved.decimals
          : undefined
        const useGrouping = resolved.grouping !== false
        return new Intl.NumberFormat('en-US', {
          useGrouping,
          ...(decimals !== undefined
            ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals }
            : {}),
        }).format(num)
      }
      case 'formatCurrency': {
        const num = toFiniteNumber(resolved.value)
        if (num === null) return null
        const currency = typeof resolved.currency === 'string' && resolved.currency.trim()
          ? resolved.currency.trim().toUpperCase()
          : 'USD'
        const decimals = typeof resolved.decimals === 'number' && Number.isInteger(resolved.decimals) && resolved.decimals >= 0 && resolved.decimals <= 8
          ? resolved.decimals
          : undefined
        const useGrouping = resolved.grouping !== false
        try {
          return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency,
            useGrouping,
            ...(decimals !== undefined
              ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals }
              : {}),
          }).format(num)
        } catch {
          return `${currency} ${decimals !== undefined ? num.toFixed(decimals) : String(num)}`
        }
      }
      case 'formatString': {
        if (typeof resolved.value !== 'string') return resolved.value == null ? '' : String(resolved.value)
        return resolved.value.replace(/\$\{([^}]+)\}/g, (_match, rawPath: string) => {
          const p = rawPath.trim()
          const ptr = p.startsWith('/') ? p : `/${p}`
          const v = resolvePointer(dataModel, ptr)
          return v === undefined || v === null ? '' : String(v)
        })
      }
      default: return undefined
    }
  }
  return expr
}

/**
 * Evaluates a `@when` / `when` visibility condition against the current dataModel.
 * Supports:
 * - A2UI DynamicBoolean (`{"@path": "/..."}` or `{"@call": "eq|neq|gt|...|and|or|not", "args": {...}}`)
 * - Compact condition (`{"field": "/path" | "fieldId", "op": "eq|neq|in|not-in|gt|gte|lt|lte|empty|not-empty|checked", "value": ...}`)
 * Defaults to visible (`true`) if the condition cannot be evaluated safely.
 */
export function evaluateDynamicBoolean(expr: unknown, dataModel: Record<string, unknown>): boolean {
  if (expr === undefined || expr === null) return true
  if (typeof expr === 'boolean') return expr
  if (typeof expr !== 'object' || Array.isArray(expr)) return true
  const rec = expr as Record<string, unknown>

  if (typeof rec.field === 'string' && typeof rec.op === 'string') {
    const pointer = rec.field.startsWith('/') ? rec.field : `/${rec.field}`
    const actual = resolvePointer(dataModel, pointer)
    const target = rec.value
    switch (rec.op) {
      case 'eq': return actual === target || String(actual ?? '') === String(target ?? '')
      case 'neq': return !(actual === target || String(actual ?? '') === String(target ?? ''))
      case 'in': return Array.isArray(target) && (Array.isArray(actual) ? actual.some(v => target.includes(v)) : target.includes(actual))
      case 'not-in': return Array.isArray(target) && !(Array.isArray(actual) ? actual.some(v => target.includes(v)) : target.includes(actual))
      case 'gt': return (compareValues(actual, target) ?? NaN) > 0
      case 'gte': return (compareValues(actual, target) ?? NaN) >= 0
      case 'lt': return (compareValues(actual, target) ?? NaN) < 0
      case 'lte': return (compareValues(actual, target) ?? NaN) <= 0
      case 'empty': return isValueEmpty(actual)
      case 'not-empty': return !isValueEmpty(actual)
      case 'checked': return actual === true
      default: return true
    }
  }

  const resolved = resolveDynamicValue(expr, dataModel)
  return resolved === undefined ? true : Boolean(resolved)
}

function collectBoundPath(value: unknown, out: Set<string>): void {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const rec = value as Record<string, unknown>
    if (typeof rec['@path'] === 'string' && rec['@path'].startsWith('/')) {
      out.add(rec['@path'])
    }
  }
}

/**
 * Walks the component tree from `rootId` and collects every bound `@path` belonging to
 * nodes hidden by `@when` / `when` (including descendants of hidden containers).
 */
export function collectHiddenPaths(
  state: { rootId?: string | null; components: ReadonlyMap<string, A2UIComponentNode> },
  data: Record<string, unknown>,
): Set<string> {
  const hidden = new Set<string>()
  const visited = new Set<string>()
  const rootId = state.rootId ?? 'root'

  const walk = (id: string, ancestorHidden: boolean, depth: number): void => {
    if (depth > 32) return
    const key = `${id}:${ancestorHidden ? 1 : 0}`
    if (visited.has(key)) return
    visited.add(key)

    const node = state.components.get(id)
    if (!node) return

    const condition = node['@when'] ?? node.when
    const isHidden = ancestorHidden || (condition !== undefined && !evaluateDynamicBoolean(condition, data))
    if (isHidden) {
      collectBoundPath(node.value, hidden)
      collectBoundPath(node.items, hidden)
      if (typeof node.props === 'object' && node.props !== null && !Array.isArray(node.props)) {
        const props = node.props as Record<string, unknown>
        collectBoundPath(props.value, hidden)
        collectBoundPath(props.items, hidden)
      }
    }

    if (Array.isArray(node.children)) {
      for (const childId of node.children) {
        if (typeof childId === 'string') walk(childId, isHidden, depth + 1)
      }
    }
    if (typeof node.child === 'string') walk(node.child, isHidden, depth + 1)
    if (Array.isArray(node.tabs)) {
      for (const tab of node.tabs) {
        if (typeof tab?.child === 'string') walk(tab.child, isHidden, depth + 1)
      }
    }
    if (typeof node.trigger === 'string') walk(node.trigger, isHidden, depth + 1)
    if (node.component === 'Modal' && typeof node.content === 'string') {
      walk(node.content, isHidden, depth + 1)
    }
  }

  walk(rootId, false, 0)
  return hidden
}

/**
 * Returns true if a validation check condition references any `@path` in `paths`.
 */
export function conditionReferencesAnyPath(condition: unknown, paths: ReadonlySet<string>): boolean {
  if (paths.size === 0 || !condition || typeof condition !== 'object') return false
  if (Array.isArray(condition)) {
    return condition.some(item => conditionReferencesAnyPath(item, paths))
  }
  const rec = condition as Record<string, unknown>
  if (typeof rec['@path'] === 'string' && paths.has(rec['@path'])) {
    return true
  }
  return Object.values(rec).some(val => conditionReferencesAnyPath(val, paths))
}
