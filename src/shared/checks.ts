import {
  analyzeRegex,
  AndImplementation,
  NotImplementation,
  OrImplementation,
  V10_VALIDATION_FUNCTION_IMPLEMENTATIONS,
} from '@a2ui/web_core/v1_0'
import {
  EqImplementation,
  GteImplementation,
  GtImplementation,
  InListImplementation,
  IsEmptyImplementation,
  LteImplementation,
  LtImplementation,
  NeqImplementation,
  NotEmptyImplementation,
} from './functions.js'
import type { A2UICheck } from './types.js'

export const checkFunctions = [
  ...V10_VALIDATION_FUNCTION_IMPLEMENTATIONS,
  AndImplementation,
  OrImplementation,
  NotImplementation,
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

export function parseChecks(raw: unknown): A2UICheck[] | null {
  if (!Array.isArray(raw)) return null
  const checks: A2UICheck[] = []
  for (const rule of raw) {
    if (!rule || !isExpression(rule.condition)) return null
    if (rule.message !== undefined && typeof rule.message !== 'string') return null
    const check: A2UICheck = { condition: rule.condition }
    if (rule.message) check.message = rule.message
    checks.push(check)
  }
  return checks
}

function isExpression(value: unknown): value is A2UICheck['condition'] {
  if (!value || typeof value !== 'object') return false
  if ('@path' in value) {
    if (Object.keys(value).length !== 1) return false
    return typeof value['@path'] === 'string' && value['@path'].startsWith('/')
  }
  if (!('@call' in value) || !('args' in value)) return false
  if (Object.keys(value).length !== 2) return false
  const fn = checkFunctions.find(candidate => candidate.name === value['@call'])
  const args = value.args
  if (!fn || !args || typeof args !== 'object') return false
  if (!fn.schema.safeParse(args).success) return false

  // A2UI argument schemas accept nested calls without resolving their names or arguments.
  if ('values' in args && Array.isArray(args.values)) {
    return args.values.every(item => typeof item === 'boolean' || isExpression(item))
  }
  if ('pattern' in args && typeof args.pattern === 'string' && !analyzeRegex(args.pattern).ok) return false
  if ('value' in args) {
    return typeof args.value !== 'object' || args.value === null || isExpression(args.value)
  }
  if ('left' in args && 'right' in args) {
    const okLeft = typeof args.left !== 'object' || args.left === null || isExpression(args.left)
    const okRight = typeof args.right !== 'object' || args.right === null || isExpression(args.right)
    return okLeft && okRight
  }
  return false
}
