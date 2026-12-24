import type { LensThemePresetName } from '../shared/types.js'
import {
  buildThemeVariablesCss,
  LENS_THEME_PRESETS,
  resolveThemePreset,
} from './theme-presets.js'
import { typography } from './typography.js'

export {
  buildThemeVariables,
  buildThemeVariablesCss,
  LENS_THEME_PRESETS,
  resolveThemePreset,
  type LensHostVarMap,
  type LensPaletteTokens,
  type LensThemePreset,
} from './theme-presets.js'

/**
 * Default CVD-safe chart palettes aligned with the default `oxide` theme preset.
 */
export const CHART_PALETTE_LIGHT = LENS_THEME_PRESETS.oxide.light.chart
export const CHART_PALETTE_DARK = LENS_THEME_PRESETS.oxide.dark.chart

export const CHART_PALETTE_VARS = [
  'var(--lens-chart-1, #ff6b35)',
  'var(--lens-chart-2, #0d9488)',
  'var(--lens-chart-3, #3d6fd6)',
  'var(--lens-chart-4, #d97706)',
  'var(--lens-chart-5, #e11d48)',
  'var(--lens-chart-6, #7c3aed)',
] as const

export const cssVar = {
  bg: 'var(--lens-bg, var(--surface-strong, light-dark(#ffffff, #17181d)))',
  bgMuted: 'var(--lens-surface, var(--surface-strong, light-dark(#f7f7f8, #22232a)))',
  well: 'var(--lens-well, light-dark(rgba(15, 23, 42, 0.035), rgba(255, 255, 255, 0.048)))',
  shimmer: 'var(--lens-shimmer, light-dark(rgba(15, 23, 42, 0.085), rgba(255, 255, 255, 0.11)))',
  border: 'var(--lens-border, var(--line, light-dark(#00000014, #ffffff14)))',
  text: 'var(--lens-text, var(--ink, light-dark(#0a0a0a, #f5f5f4)))',
  muted: 'var(--lens-muted, var(--muted, light-dark(#71717a, #a1a1aa)))',
  accent: 'var(--lens-primary, var(--brand, light-dark(#ff6b35, #ff8a4a)))',
  accentHover: 'var(--lens-primary-hover, var(--brand-hover, light-dark(#ea580c, #ff6b35)))',
  accentText: 'var(--lens-on-primary, light-dark(#ffffff, #16110e))',
  accentLabel: 'var(--lens-primary-text, var(--brand-text, light-dark(#c2410c, #fed7aa)))',
  accentSoft: 'var(--lens-primary-soft, var(--brand-soft, light-dark(#fff1e8, #2a1d15)))',
  accentLine: 'var(--lens-primary-line, var(--brand-line, light-dark(#ff6b3559, #ff8a4a59)))',
  focusRing: 'var(--lens-focus-ring, var(--focus-ring, light-dark(#c2410c, #fed7aa)))',
  badgeNeutralBg: 'var(--lens-well, light-dark(rgba(15, 23, 42, 0.05), rgba(255, 255, 255, 0.08)))',
  badgeNeutralText: 'var(--lens-muted, light-dark(#52525b, #d4d4d8))',
  badgeInfoBg: 'var(--lens-info-soft, light-dark(rgba(14, 165, 233, 0.12), rgba(56, 189, 248, 0.16)))',
  badgeInfoText: 'var(--lens-info, light-dark(#0284c7, #38bdf8))',
  badgeSuccessBg: 'var(--lens-success-soft, light-dark(rgba(16, 185, 129, 0.12), rgba(52, 211, 153, 0.16)))',
  badgeSuccessText: 'var(--lens-success, light-dark(#059669, #34d399))',
  badgeWarnBg: 'var(--lens-warning-soft, light-dark(rgba(245, 158, 11, 0.13), rgba(251, 191, 36, 0.17)))',
  badgeWarnText: 'var(--lens-warning, light-dark(#b45309, #fbbf24))',
  badgeDangerBg: 'var(--lens-danger-soft, light-dark(rgba(220, 38, 38, 0.12), rgba(248, 113, 113, 0.16)))',
  badgeDangerText: 'var(--lens-danger, light-dark(#dc2626, #f87171))',
} as const

export function toneColors(tone: unknown): { bg: string; text: string; border: string } {
  switch (tone) {
    case 'info':
      return { bg: cssVar.badgeInfoBg, text: cssVar.badgeInfoText, border: cssVar.badgeInfoText }
    case 'success':
    case 'good':
    case 'positive':
      return { bg: cssVar.badgeSuccessBg, text: cssVar.badgeSuccessText, border: cssVar.badgeSuccessText }
    case 'warn':
    case 'warning':
    case 'caution':
      return { bg: cssVar.badgeWarnBg, text: cssVar.badgeWarnText, border: cssVar.badgeWarnText }
    case 'danger':
    case 'error':
    case 'bad':
    case 'negative':
      return { bg: cssVar.badgeDangerBg, text: cssVar.badgeDangerText, border: cssVar.badgeDangerText }
    default:
      return { bg: cssVar.badgeNeutralBg, text: cssVar.badgeNeutralText, border: cssVar.border }
  }
}

export const LENS_INTERACTION_CSS = `
  @keyframes lens-fade-in {
    from {
      opacity: 0;
      transform: translateY(3px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes lens-modal-backdrop {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @keyframes lens-modal-in {
    from {
      opacity: 0;
      transform: scale(0.97) translateY(6px);
    }
    to {
      opacity: 1;
      transform: scale(1) translateY(0);
    }
  }

  .lens-modal-backdrop {
    animation: lens-modal-backdrop 150ms ease-out both;
  }

  .lens-modal-dialog {
    animation: lens-modal-in 180ms cubic-bezier(0.2, 0, 0, 1) both;
  }

  .lens-btn {
    transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform 120ms ease, opacity 150ms ease;
  }
  .lens-btn:active:not(:disabled) {
    transform: scale(0.975);
  }
  .lens-btn-primary:hover:not(:disabled) {
    background: var(--lens-primary-hover) !important;
  }
  .lens-btn-ghost:hover:not(:disabled) {
    background: var(--lens-well) !important;
    color: var(--lens-text) !important;
    border-color: color-mix(in srgb, var(--lens-text) 20%, var(--lens-border)) !important;
  }

  .lens-pill-btn {
    transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform 120ms ease;
  }
  .lens-pill-btn:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--lens-text) 22%, var(--lens-border)) !important;
    color: var(--lens-text) !important;
  }
  .lens-pill-btn:active:not(:disabled) {
    transform: scale(0.98);
  }

  .lens-tab {
    transition: color 150ms ease, border-color 150ms ease, background-color 150ms ease, transform 120ms ease;
  }
  .lens-tab:hover:not(:disabled) {
    color: var(--lens-text) !important;
    background: var(--lens-well) !important;
  }
  .lens-tab:active:not(:disabled) {
    transform: scale(0.98);
  }

  .lens-tab-panel {
    animation: lens-fade-in 160ms ease-out both;
  }

  .lens-choice {
    transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform 120ms ease;
  }
  .lens-choice:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--lens-primary) 45%, var(--lens-border)) !important;
  }
  .lens-choice:active:not(:disabled) {
    transform: scale(0.98);
  }

  .lens-quiz-opt {
    transition: background-color 150ms ease, border-color 150ms ease, transform 120ms ease;
  }
  .lens-quiz-opt:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--lens-primary) 35%, var(--lens-border)) !important;
    background: color-mix(in srgb, var(--lens-primary) 5%, var(--lens-well)) !important;
  }
  .lens-quiz-opt:active:not(:disabled) {
    transform: scale(0.985);
  }

  .lens-check {
    transition: background-color 150ms ease, border-color 150ms ease, transform 120ms ease;
  }
  .lens-check:hover {
    background: color-mix(in srgb, var(--lens-primary) 6%, var(--lens-well)) !important;
  }
  .lens-check:active {
    transform: scale(0.99);
  }

  .lens-input {
    transition: border-color 160ms ease, box-shadow 160ms ease, background-color 160ms ease;
  }
  .lens-input:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--lens-text) 22%, var(--lens-border)) !important;
  }
  .lens-input:focus,
  .lens-input:focus-visible {
    outline: none;
    border-color: var(--lens-primary) !important;
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--lens-primary) 15%, transparent);
  }

  .lens-table-th {
    transition: background-color 140ms ease, color 140ms ease;
  }
  .lens-table-th:hover {
    background: var(--lens-well) !important;
    color: var(--lens-text) !important;
  }
  .lens-table-th:active {
    opacity: 0.75;
  }

  .lens-table-row {
    transition: background-color 120ms ease;
  }
  .lens-table-row:hover {
    background: var(--lens-well);
  }

  .lens-chevron {
    display: inline-block;
    transition: transform 160ms ease, color 140ms ease;
  }
  .lens-chevron[aria-expanded="true"] {
    transform: rotate(90deg);
    color: var(--lens-text) !important;
  }

  .lens-detail-row {
    animation: lens-fade-in 150ms ease-out both;
  }

  .lens-card-interactive {
    transition: border-color 160ms ease, transform 140ms ease, box-shadow 160ms ease;
  }
  .lens-card-interactive:hover {
    border-color: color-mix(in srgb, var(--lens-primary) 45%, var(--lens-border)) !important;
    transform: translateY(-1px);
  }
  .lens-card-interactive:active {
    transform: scale(0.985);
  }

  .lens-progress-fill {
    transition: width 280ms cubic-bezier(0.2, 0, 0, 1), stroke-dashoffset 320ms cubic-bezier(0.2, 0, 0, 1);
  }

  @keyframes lens-step-halo {
    0%, 100% {
      box-shadow: 0 0 0 0 color-mix(in srgb, var(--lens-primary) 26%, transparent);
    }
    50% {
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--lens-primary) 12%, transparent);
    }
  }

  .lens-step-current-badge {
    animation: lens-step-halo 2.2s ease-in-out infinite;
  }

  .lens-step-row {
    border-radius: 8px;
    transition: background-color 140ms ease;
  }
  .lens-step-row:hover {
    background: var(--lens-well);
  }

  .lens-chart-bar {
    transition: opacity 150ms ease, filter 150ms ease;
  }
  .lens-chart-slice {
    transition: stroke-width 160ms ease, opacity 150ms ease;
    cursor: pointer;
  }
  .lens-chart-point {
    transition: r 150ms ease, opacity 150ms ease;
  }
  .lens-chart-legend {
    transition: opacity 150ms ease, color 150ms ease, transform 120ms ease;
  }
  .lens-chart-legend:hover {
    opacity: 0.85;
  }
  .lens-chart-legend:active {
    transform: scale(0.96);
  }
  .lens-chart-tooltip {
    animation: lens-fade-in 120ms ease-out both;
  }

  @keyframes lens-check-pop {
    from {
      opacity: 0;
      transform: scale(0.55);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  .lens-range {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 5px;
    border-radius: 999px;
    cursor: pointer;
    outline: none;
    margin: 8px 0 6px;
    background: linear-gradient(
      to right,
      var(--lens-slider-thumb-color, var(--lens-primary)) 0%,
      var(--lens-slider-thumb-color, var(--lens-primary)) var(--lens-slider-pct, 50%),
      color-mix(in srgb, var(--lens-text) 10%, transparent) var(--lens-slider-pct, 50%),
      color-mix(in srgb, var(--lens-text) 10%, transparent) 100%
    );
    transition: opacity 150ms ease;
  }
  .lens-range:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .lens-range::-webkit-slider-runnable-track {
    height: 5px;
    border-radius: 999px;
    background: transparent;
  }
  .lens-range::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 16px;
    height: 16px;
    border-radius: 999px;
    background: var(--lens-bg);
    border: 2.5px solid var(--lens-slider-thumb-color, var(--lens-primary));
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
    margin-top: -5.5px;
    transition: transform 140ms cubic-bezier(0.2, 0, 0, 1), box-shadow 160ms ease;
  }
  .lens-range:hover:not(:disabled)::-webkit-slider-thumb {
    transform: scale(1.14);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--lens-primary) 16%, transparent), 0 1px 3px rgba(0, 0, 0, 0.14);
  }
  .lens-range:active:not(:disabled)::-webkit-slider-thumb,
  .lens-range:focus-visible:not(:disabled)::-webkit-slider-thumb {
    transform: scale(1.18);
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--lens-primary) 22%, transparent), 0 1px 3px rgba(0, 0, 0, 0.14);
  }
  .lens-range::-moz-range-track {
    height: 5px;
    border-radius: 999px;
    background: transparent;
  }
  .lens-range::-moz-range-thumb {
    width: 16px;
    height: 16px;
    box-sizing: border-box;
    border-radius: 999px;
    background: var(--lens-bg);
    border: 2.5px solid var(--lens-slider-thumb-color, var(--lens-primary));
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
    transition: transform 140ms cubic-bezier(0.2, 0, 0, 1), box-shadow 160ms ease;
  }
  .lens-range:hover:not(:disabled)::-moz-range-thumb {
    transform: scale(1.14);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--lens-primary) 16%, transparent);
  }
  .lens-range:active:not(:disabled)::-moz-range-thumb,
  .lens-range:focus-visible:not(:disabled)::-moz-range-thumb {
    transform: scale(1.18);
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--lens-primary) 22%, transparent);
  }

  .lens-checkbox-box {
    width: 18px;
    height: 18px;
    border-radius: 6px;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    transition: background-color 150ms ease, border-color 150ms ease, transform 120ms ease;
  }
  .lens-checkbox-box svg {
    animation: lens-check-pop 150ms cubic-bezier(0.2, 0, 0, 1) both;
  }

  .lens-radio-dot {
    width: 18px;
    height: 18px;
    border-radius: 999px;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    transition: border-color 150ms ease, background-color 150ms ease;
  }
  .lens-radio-dot > span {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    animation: lens-check-pop 150ms cubic-bezier(0.2, 0, 0, 1) both;
  }

  @media (prefers-reduced-motion: reduce) {
    .lens-modal-backdrop,
    .lens-modal-dialog,
    .lens-tab-panel,
    .lens-detail-row,
    .lens-chart-tooltip,
    .lens-checkbox-box svg,
    .lens-radio-dot > span,
    .lens-step-current-badge {
      animation: none !important;
    }
    .lens-btn,
    .lens-pill-btn,
    .lens-tab,
    .lens-choice,
    .lens-quiz-opt,
    .lens-check,
    .lens-input,
    .lens-table-th,
    .lens-table-row,
    .lens-chevron,
    .lens-card-interactive,
    .lens-progress-fill,
    .lens-chart-bar,
    .lens-chart-slice,
    .lens-chart-point,
    .lens-chart-legend,
    .lens-range,
    .lens-range::-webkit-slider-thumb,
    .lens-range::-moz-range-thumb,
    .lens-checkbox-box,
    .lens-radio-dot,
    .lens-step-row {
      transition: none !important;
    }
  }
`

export function buildOfficialThemeCss(
  theme?: LensThemePresetName,
  accentColor?: string,
): string {
  const preset = resolveThemePreset(theme)
  const validAccent =
    accentColor && /^(?:#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8})$/.test(accentColor.trim())
      ? accentColor.trim()
      : undefined
  const sliderThumbLight = validAccent ?? preset.light.primary
  const sliderThumbDark = validAccent ?? preset.dark.primary

  return `
  ${LENS_INTERACTION_CSS}

  .lens {
    color-scheme: inherit;
    font-family: inherit;
    font-size: ${typography.prose.fontSize}px;
    font-weight: ${typography.prose.fontWeight};
    line-height: ${typography.prose.lineHeight};
${buildThemeVariablesCss(theme, accentColor)}
    --a2ui-color-background: var(--lens-bg);
    --a2ui-color-surface: var(--lens-surface);
    --a2ui-color-on-background: var(--lens-text);
    --a2ui-color-on-surface: var(--lens-text);
    --a2ui-color-input: var(--lens-bg);
    --a2ui-color-on-input: var(--lens-text);
    --a2ui-color-primary: var(--lens-primary);
    --a2ui-color-on-primary: var(--lens-on-primary);
    --a2ui-color-primary-hover: var(--lens-primary-hover);
    --a2ui-color-secondary: var(--lens-well);
    --a2ui-color-on-secondary: var(--lens-text);
    --a2ui-color-secondary-hover: var(--lens-shimmer);
    --a2ui-color-border: var(--lens-border);
    --a2ui-border-width: 1px;
    --a2ui-border: 1px solid var(--lens-border);
    --a2ui-text-caption-color: var(--lens-muted);
    --a2ui-textfield-color-error: var(--lens-danger);
    --a2ui-choicepicker-color-error: var(--lens-danger);
    --a2ui-checkbox-color-error: var(--lens-danger);
    --a2ui-slider-color-error: var(--lens-danger);
    --a2ui-spacing-xs: 4px;
    --a2ui-spacing-s: 6px;
    --a2ui-spacing-m: 10px;
    --a2ui-spacing-l: 16px;
    --a2ui-spacing-xl: 24px;
    --a2ui-column-gap: 16px;
    --a2ui-row-gap: 12px;
    --a2ui-border-radius: 10px;
    --a2ui-font-size: ${typography.prose.fontSize}px;
    --a2ui-font-size-xs: 12px;
    --a2ui-font-size-s: 13px;
    --a2ui-font-size-m: var(--a2ui-font-size);
    --a2ui-font-size-l: 16px;
    --a2ui-font-size-xl: 18px;
    --a2ui-font-size-2xl: 20px;
    --a2ui-line-height-headings: 1.35;
    --a2ui-line-height-body: ${typography.prose.lineHeight};
    --a2ui-label-font-size: 13px;
    --a2ui-label-font-weight: 500;
    --a2ui-card-margin: 0;
    --a2ui-card-padding: 16px 18px;
    --a2ui-card-border-radius: 12px;
    --a2ui-card-box-shadow: none;
    --a2ui-textfield-padding: 9px 12px;
    --a2ui-textfield-border-radius: 10px;
    --a2ui-button-margin: 4px 0 0 0;
    --a2ui-button-border-radius: 8px;
    --a2ui-button-padding: 8px 16px;
    --a2ui-button-font-weight: 500;
    --a2ui-checkbox-margin: 0;
    --a2ui-checkbox-label-font-weight: 400;
    --a2ui-choicepicker-label-font-weight: 400;
    --a2ui-slider-margin: 0;
    --a2ui-slider-label-font-weight: 500;
    --a2ui-slider-thumb-color: ${sliderThumbLight};
    --a2ui-slider-track-color: transparent;
    --a2ui-tabs-border: 1px solid var(--lens-border);
    --a2ui-tabs-header-color: var(--lens-muted);
    accent-color: var(--a2ui-slider-thumb-color);
  }

  @media (prefers-color-scheme: dark) {
    .lens {
      --a2ui-slider-thumb-color: ${sliderThumbDark};
    }
  }

  /* Nested Card recession: render inner cards as quiet recessed wells */
  .lens a2ui-card a2ui-card {
    --a2ui-color-surface: var(--lens-well);
    --a2ui-card-box-shadow: none;
    --a2ui-card-padding: 12px 14px;
    --a2ui-card-border-radius: 10px;
  }

  /* Strict width containment so inner SVGs/tables never blow out parent columns */
  .lens,
  .lens a2ui-basic-column,
  .lens a2ui-basic-column > *,
  .lens a2ui-basic-row > * {
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
  }

  /* Layout depth gap decay */
  .lens a2ui-basic-column a2ui-basic-column {
    --a2ui-column-gap: 10px;
  }

  /* Balanced Stat-row grid */
  .lens a2ui-basic-row:has([data-lens-stat]) {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 10px;
  }

  .lens .a2ui-tab-bar {
    overflow-x: auto;
    white-space: nowrap;
  }

  .lens .a2ui-tab-button {
    font-family: inherit;
    font-size: ${typography.tab.fontSize}px;
    font-weight: ${typography.tab.fontWeight};
  }

  .lens .a2ui-tab-button-active {
    color: var(--lens-primary-text);
    border-bottom-color: var(--lens-primary);
    font-weight: ${typography.activeTabWeight};
  }

  .lens a2ui-basic-row {
    flex-wrap: wrap;
    align-items: stretch;
  }

  .lens a2ui-basic-row > a2ui-card {
    flex: 1 1 220px;
    min-width: 0;
  }

  /* Crisp non-italic silver-gray captions inside Shadow DOM */
  .lens a2ui-text,
  .lens .a2ui-text-caption,
  .lens [variant="caption"] {
    font-style: normal;
  }

  /* Tactile interaction transitions for native A2UI controls */
  .lens button,
  .lens .a2ui-tab-button,
  .lens .a2ui-chip,
  .lens .a2ui-option-label,
  .lens a2ui-button,
  .lens a2ui-checkbox,
  .lens a2ui-slider {
    transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform 120ms ease, opacity 150ms ease;
  }

  .lens button:active:not(:disabled),
  .lens .a2ui-tab-button:active:not(:disabled),
  .lens .a2ui-chip:active:not(:disabled) {
    transform: scale(0.975);
  }

  .lens .a2ui-tab-button:hover:not(:disabled) {
    color: var(--lens-text);
    background: var(--lens-well);
  }

  .lens .a2ui-chip:hover:not(:disabled),
  .lens .a2ui-option-label:hover {
    border-color: color-mix(in srgb, var(--lens-primary) 45%, var(--lens-border));
  }

  .lens input,
  .lens select,
  .lens textarea {
    transition: border-color 160ms ease, box-shadow 160ms ease, background-color 160ms ease;
  }

  /* Quiet warm focus ring */
  .lens input:focus,
  .lens input:focus-visible,
  .lens select:focus,
  .lens select:focus-visible,
  .lens textarea:focus,
  .lens textarea:focus-visible {
    outline: none;
    border-color: var(--lens-primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--lens-primary) 16%, transparent);
  }

  .lens input[type="date"],
  .lens input[type="time"],
  .lens input[type="datetime-local"] {
    cursor: pointer;
  }

  .lens input[type="date"]::-webkit-calendar-picker-indicator,
  .lens input[type="time"]::-webkit-calendar-picker-indicator,
  .lens input[type="datetime-local"]::-webkit-calendar-picker-indicator {
    cursor: pointer;
  }

  .lens button:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--lens-primary) 45%, transparent);
    outline-offset: 1px;
  }

  @keyframes lens-appear {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .lens > * {
    animation: lens-appear 180ms ease-out both;
  }

  @media (prefers-reduced-motion: reduce) {
    .lens > *,
    .lens * {
      animation: none !important;
      transition: none !important;
    }
  }
`
}

export const OFFICIAL_THEME_CSS = buildOfficialThemeCss('oxide')

const NUMBER_UNIT_RE = /^([^0-9+\-−]*?)([-+−]?\d[\d,]*(?:\.\d+)?)(.*)$/
const DIGIT_RE = /\d/

export function splitNumberUnit(raw: string | number): {
  prefix: string
  number: string
  suffix: string
} {
  const text = String(raw)
  const match = NUMBER_UNIT_RE.exec(text)
  if (!match) return { prefix: '', number: text, suffix: '' }
  const [, prefix, number, suffix] = match
  // Multi-number values like "3/5" or "2026-10" stay intact.
  if (DIGIT_RE.test(prefix) || DIGIT_RE.test(suffix)) {
    return { prefix: '', number: text, suffix: '' }
  }
  return { prefix, number, suffix }
}

const SIGNED_NUMERIC_RE = /^[-+−]?\d[\d,]*(?:\.\d+)?%?$/

/**
 * Formats a raw numeric value for display inside Stat cards while cleaning IEEE 754 noise.
 */
export function formatStatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const cleaned = Number(value.toPrecision(12))
  const normalized = Object.is(cleaned, -0) ? 0 : cleaned
  const maximumFractionDigits = normalized !== 0 && Math.abs(normalized) < 0.01 ? 4 : 2
  return new Intl.NumberFormat('en-US', { maximumFractionDigits }).format(normalized)
}

/**
 * Escapes a CSV cell and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR)
 * while leaving genuine signed numbers and percentages intact.
 */
export function csvEscapeCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value)
  const safe =
    str.length > 0 &&
    /^[=+\-@\t\r]/.test(str) &&
    !SIGNED_NUMERIC_RE.test(str.trim())
      ? `'${str}`
      : str
  return `"${safe.replace(/"/g, '""')}"`
}

const UNIT_MULTIPLIERS: Record<string, number> = {
  k: 1e3,
  m: 1e6,
  b: 1e9,
  '万': 1e4,
  '亿': 1e8,
}

/**
 * Parses human-formatted numbers (commas, currency symbols, %, k/m/b, 万/亿) for accurate sorting & totals.
 */
export function parseNumericValue(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const cleaned = trimmed
    .replace(/^[¥$€£￥]\s*/, '')
    .replace(/,/g, '')
    .replace(/−/g, '-')
  const match = /^([+-]?\d+(?:\.\d+)?)\s*(%|k|K|m|M|b|B|万|亿)?$/.exec(cleaned)
  if (!match) return null
  const base = Number(match[1])
  if (!Number.isFinite(base)) return null
  const suffix = match[2]
  if (!suffix) return base
  if (suffix === '%') return base
  const mul = UNIT_MULTIPLIERS[suffix] ?? UNIT_MULTIPLIERS[suffix.toLowerCase()] ?? 1
  return base * mul
}

export function isSignedDeltaString(raw: unknown): 'pos' | 'neg' | null {
  if (typeof raw !== 'string') return null
  const t = raw.trim()
  if (/^\+\s*\d/.test(t)) return 'pos'
  if (/^[-−]\s*\d/.test(t)) return 'neg'
  return null
}
