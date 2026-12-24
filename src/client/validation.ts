import { Catalog, DataContext, DataModel, SurfaceModel } from '@a2ui/web_core'
import { checkFunctions } from '../shared/checks.js'
import { conditionReferencesAnyPath } from '../shared/functions.js'
import { BASIC_CATALOG_ID, type A2UICheck } from '../shared/types.js'

const catalog = new Catalog(BASIC_CATALOG_ID, '1.0', [], checkFunctions)

export function submissionErrors(
  checks: A2UICheck[],
  data: Record<string, unknown>,
  fallback: string,
  hiddenPaths?: ReadonlySet<string>,
): string[] {
  const surface = new SurfaceModel('validation', catalog, undefined, {}, false, new DataModel(data))
  const context = new DataContext(surface, '/')
  const errors = new Set<string>()
  for (const { condition, message } of checks) {
    if (hiddenPaths && hiddenPaths.size > 0 && conditionReferencesAnyPath(condition, hiddenPaths)) continue
    const result = context.resolveDynamicValue<boolean | { valid: boolean } | undefined>(condition)
    if (result === true || (typeof result === 'object' && result?.valid === true)) continue
    errors.add(message?.trim() || fallback)
  }
  surface.dispose()
  return [...errors]
}
