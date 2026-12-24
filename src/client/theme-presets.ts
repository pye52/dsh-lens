import type { LensThemePresetName } from '../shared/types.js'

export interface LensPaletteTokens {
  primary: string
  primaryHover: string
  primaryText: string
  primarySoft: string
  primaryLine: string
  onPrimary: string
  focusRing: string
  bg: string
  surface: string
  well: string
  shimmer: string
  border: string
  text: string
  muted: string
  success: string
  warning: string
  danger: string
  info: string
  chart: readonly [string, string, string, string, string, string]
}

export interface LensHostVarMap {
  primary?: string
  primaryHover?: string
  primaryText?: string
  primarySoft?: string
  primaryLine?: string
  onPrimary?: string
  focusRing?: string
  bg?: string
  surface?: string
  border?: string
  text?: string
  muted?: string
  success?: string
  warning?: string
  danger?: string
  info?: string
}

export interface LensThemePreset {
  name: LensThemePresetName
  light: LensPaletteTokens
  dark: LensPaletteTokens
  hostVars?: LensHostVarMap
}

/**
 * Built-in theme presets. `oxide` (default) uses a warm oxide-orange accent
 * paired with neutral paper/ink surfaces.
 */
export const LENS_THEME_PRESETS: Record<LensThemePresetName, LensThemePreset> = {
  oxide: {
    name: 'oxide',
    hostVars: {
      primary: '--brand',
      primaryHover: '--brand-hover',
      primaryText: '--brand-text',
      primarySoft: '--brand-soft',
      primaryLine: '--brand-line',
      focusRing: '--focus-ring',
      surface: '--surface-strong',
      border: '--line',
      text: '--ink',
      muted: '--muted',
      success: '--success',
      warning: '--warning',
      danger: '--danger',
      info: '--info',
    },
    light: {
      primary: '#ff6b35',
      primaryHover: '#ea580c',
      primaryText: '#c2410c',
      primarySoft: '#fff1e8',
      primaryLine: '#ff6b3559',
      onPrimary: '#ffffff',
      focusRing: '#c2410c',
      bg: '#ffffff',
      surface: '#ffffff',
      well: 'rgba(15, 23, 42, 0.035)',
      shimmer: 'rgba(15, 23, 42, 0.085)',
      border: '#00000014',
      text: '#0a0a0a',
      muted: '#71717a',
      success: '#10b981',
      warning: '#f59e0b',
      danger: '#dc2626',
      info: '#0ea5e9',
      chart: ['#ff6b35', '#0d9488', '#3d6fd6', '#d97706', '#e11d48', '#7c3aed'],
    },
    dark: {
      primary: '#ff8a4a',
      primaryHover: '#ff6b35',
      primaryText: '#fed7aa',
      primarySoft: '#2a1d15',
      primaryLine: '#ff8a4a59',
      onPrimary: '#16110e',
      focusRing: '#fed7aa',
      bg: '#17181d',
      surface: '#22232a',
      well: 'rgba(255, 255, 255, 0.048)',
      shimmer: 'rgba(255, 255, 255, 0.11)',
      border: '#ffffff14',
      text: '#f5f5f4',
      muted: '#a1a1aa',
      success: '#34d399',
      warning: '#fbbf24',
      danger: '#f87171',
      info: '#38bdf8',
      chart: ['#ff8a4a', '#2dd4bf', '#60a5fa', '#fbbf24', '#fb7185', '#a78bfa'],
    },
  },
  blue: {
    name: 'blue',
    hostVars: {
      primary: '--dsw-alias-state-business-primary',
      onPrimary: '--dsw-alias-label-on-color',
      bg: '--dsw-alias-bg-layer-1',
      surface: '--dsw-alias-card-fill',
      border: '--dsw-alias-border-l2',
      text: '--dsw-alias-label-primary',
      muted: '--dsw-alias-label-secondary',
      success: '--dsw-alias-state-success-primary',
      warning: '--dsw-alias-state-warn-label',
      danger: '--dsw-alias-state-error-primary',
    },
    light: {
      primary: '#2563eb',
      primaryHover: '#1d4ed8',
      primaryText: '#1d4ed8',
      primarySoft: '#dbeafe',
      primaryLine: '#2563eb59',
      onPrimary: '#ffffff',
      focusRing: '#2563eb',
      bg: '#ffffff',
      surface: '#f8fafc',
      well: 'rgba(15, 23, 42, 0.038)',
      shimmer: 'rgba(15, 23, 42, 0.085)',
      border: '#e5e7eb',
      text: '#111827',
      muted: '#6b7280',
      success: '#15803d',
      warning: '#b45309',
      danger: '#b91c1c',
      info: '#1d4ed8',
      chart: ['#3D6FD6', '#DC6530', '#169470', '#B88000', '#D0628F', '#6B58D0'],
    },
    dark: {
      primary: '#5b8ee6',
      primaryHover: '#7aa5ee',
      primaryText: '#93c5fd',
      primarySoft: '#172554',
      primaryLine: '#5b8ee659',
      onPrimary: '#0b1220',
      focusRing: '#93c5fd',
      bg: '#18181b',
      surface: '#222226',
      well: 'rgba(255, 255, 255, 0.052)',
      shimmer: 'rgba(255, 255, 255, 0.11)',
      border: 'rgba(255, 255, 255, 0.12)',
      text: '#f4f4f5',
      muted: '#a1a1aa',
      success: '#34d399',
      warning: '#fbbf24',
      danger: '#f87171',
      info: '#60a5fa',
      chart: ['#5B8EE6', '#D9692F', '#1F9E76', '#B88510', '#D6649A', '#8A7DE0'],
    },
  },
  neutral: {
    name: 'neutral',
    hostVars: {
      border: '--line',
      text: '--ink',
      muted: '--muted',
      surface: '--surface-strong',
    },
    light: {
      primary: '#18181b',
      primaryHover: '#27272a',
      primaryText: '#18181b',
      primarySoft: 'rgba(24, 24, 27, 0.07)',
      primaryLine: 'rgba(24, 24, 27, 0.25)',
      onPrimary: '#ffffff',
      focusRing: '#18181b',
      bg: '#ffffff',
      surface: '#fafafa',
      well: 'rgba(24, 24, 27, 0.04)',
      shimmer: 'rgba(24, 24, 27, 0.09)',
      border: 'rgba(0, 0, 0, 0.1)',
      text: '#09090b',
      muted: '#71717a',
      success: '#15803d',
      warning: '#b45309',
      danger: '#b91c1c',
      info: '#3f3f46',
      chart: ['#27272a', '#52525b', '#71717a', '#a1a1aa', '#18181b', '#d4d4d8'],
    },
    dark: {
      primary: '#e4e4e7',
      primaryHover: '#f4f4f5',
      primaryText: '#f4f4f5',
      primarySoft: 'rgba(255, 255, 255, 0.1)',
      primaryLine: 'rgba(255, 255, 255, 0.28)',
      onPrimary: '#09090b',
      focusRing: '#e4e4e7',
      bg: '#141416',
      surface: '#1d1d20',
      well: 'rgba(255, 255, 255, 0.05)',
      shimmer: 'rgba(255, 255, 255, 0.11)',
      border: 'rgba(255, 255, 255, 0.12)',
      text: '#f4f4f5',
      muted: '#a1a1aa',
      success: '#34d399',
      warning: '#fbbf24',
      danger: '#f87171',
      info: '#d4d4d8',
      chart: ['#e4e4e7', '#a1a1aa', '#71717a', '#d4d4d8', '#52525b', '#f4f4f5'],
    },
  },
}

const HEX_COLOR_RE = /^(?:#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8})$/

export function resolveThemePreset(name?: LensThemePresetName): LensThemePreset {
  if (name && name in LENS_THEME_PRESETS) return LENS_THEME_PRESETS[name]
  return LENS_THEME_PRESETS.oxide
}

function tokenPair(light: string, dark: string, hostVar?: string): string {
  const pair = `light-dark(${light}, ${dark})`
  return hostVar ? `var(${hostVar}, ${pair})` : pair
}

/**
 * Generates decoupled `--lens-*` CSS custom property values for both Light DOM and Shadow DOM.
 * Supports switching presets (`oxide`, `blue`, `neutral`) and optional hex `accentColor` override.
 */
export function buildThemeVariables(
  name?: LensThemePresetName,
  accentColor?: string,
): Record<string, string> {
  const preset = resolveThemePreset(name)
  const { light, dark, hostVars } = preset
  const accent = accentColor && HEX_COLOR_RE.test(accentColor.trim()) ? accentColor.trim() : undefined

  const primary = accent ?? tokenPair(light.primary, dark.primary, hostVars?.primary)
  const primaryHover = accent
    ? `color-mix(in oklab, ${accent} 86%, light-dark(#000000, #ffffff))`
    : tokenPair(light.primaryHover, dark.primaryHover, hostVars?.primaryHover)
  const primaryText = accent
    ? `color-mix(in oklab, ${accent} 82%, light-dark(#000000, #ffffff))`
    : tokenPair(light.primaryText, dark.primaryText, hostVars?.primaryText)
  const primarySoft = accent
    ? `color-mix(in oklab, ${accent} light-dark(12%, 18%), transparent)`
    : tokenPair(light.primarySoft, dark.primarySoft, hostVars?.primarySoft)
  const primaryLine = accent
    ? `color-mix(in oklab, ${accent} 38%, transparent)`
    : tokenPair(light.primaryLine, dark.primaryLine, hostVars?.primaryLine)
  const focusRing = accent
    ? `color-mix(in oklab, ${accent} 65%, light-dark(#000000, #ffffff))`
    : tokenPair(light.focusRing, dark.focusRing, hostVars?.focusRing)

  const success = tokenPair(light.success, dark.success, hostVars?.success)
  const warning = tokenPair(light.warning, dark.warning, hostVars?.warning)
  const danger = tokenPair(light.danger, dark.danger, hostVars?.danger)
  const info = tokenPair(light.info, dark.info, hostVars?.info)

  return {
    '--lens-primary': primary,
    '--lens-primary-hover': primaryHover,
    '--lens-primary-text': primaryText,
    '--lens-primary-soft': primarySoft,
    '--lens-primary-line': primaryLine,
    '--lens-on-primary': accent ? '#ffffff' : tokenPair(light.onPrimary, dark.onPrimary, hostVars?.onPrimary),
    '--lens-focus-ring': focusRing,
    '--lens-bg': tokenPair(light.bg, dark.bg, hostVars?.bg),
    '--lens-surface': tokenPair(light.surface, dark.surface, hostVars?.surface),
    '--lens-well': tokenPair(light.well, dark.well),
    '--lens-shimmer': tokenPair(light.shimmer, dark.shimmer),
    '--lens-border': tokenPair(light.border, dark.border, hostVars?.border),
    '--lens-text': tokenPair(light.text, dark.text, hostVars?.text),
    '--lens-muted': tokenPair(light.muted, dark.muted, hostVars?.muted),
    '--lens-success': success,
    '--lens-success-soft': `color-mix(in oklab, ${success} light-dark(12%, 16%), transparent)`,
    '--lens-warning': warning,
    '--lens-warning-soft': `color-mix(in oklab, ${warning} light-dark(13%, 17%), transparent)`,
    '--lens-danger': danger,
    '--lens-danger-soft': `color-mix(in oklab, ${danger} light-dark(12%, 16%), transparent)`,
    '--lens-info': info,
    '--lens-info-soft': `color-mix(in oklab, ${info} light-dark(12%, 16%), transparent)`,
    '--lens-chart-1': accent ?? `light-dark(${light.chart[0]}, ${dark.chart[0]})`,
    '--lens-chart-2': `light-dark(${light.chart[1]}, ${dark.chart[1]})`,
    '--lens-chart-3': `light-dark(${light.chart[2]}, ${dark.chart[2]})`,
    '--lens-chart-4': `light-dark(${light.chart[3]}, ${dark.chart[3]})`,
    '--lens-chart-5': `light-dark(${light.chart[4]}, ${dark.chart[4]})`,
    '--lens-chart-6': `light-dark(${light.chart[5]}, ${dark.chart[5]})`,
  }
}

export function buildThemeVariablesCss(
  name?: LensThemePresetName,
  accentColor?: string,
): string {
  const vars = buildThemeVariables(name, accentColor)
  return Object.entries(vars)
    .map(([key, value]) => `    ${key}: ${value};`)
    .join('\n')
}
