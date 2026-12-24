import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLensT } from './locale.js'
import { cssVar } from './theme.js'
import { typography } from './typography.js'

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const YEAR_RANGE_PAD = 10

export interface ParsedIsoDate {
  year: number
  month: number // 0-indexed (0..11)
  day: number   // 1-indexed (1..31)
}

export interface CalendarCell {
  iso: string
  day: number
  inCurrentMonth: boolean
  isToday: boolean
}

export function getLocalIsoDate(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Strips timezone indicators and trailing seconds without shifting local time.
 */
export function normalizeDateTimePart(value: string, kind: 'date' | 'time'): string {
  if (!value) return ''
  if (value.includes('T')) {
    const [datePart, timePart] = value.split('T')
    if (kind === 'date') return datePart?.slice(0, 10) ?? ''
    return timePart?.slice(0, 5) ?? ''
  }
  if (kind === 'date') return value.includes('-') ? value.slice(0, 10) : ''
  return value.includes(':') ? value.slice(0, 5) : ''
}

export function parseIsoDate(iso: string): ParsedIsoDate | null {
  const match = ISO_DATE_RE.exec(iso)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const check = new Date(year, month, day)
  if (check.getFullYear() !== year || check.getMonth() !== month || check.getDate() !== day) {
    return null
  }
  return { year, month, day }
}

export function toIsoDate(year: number, month: number, day: number): string {
  const normalized = new Date(year, month, day)
  return getLocalIsoDate(normalized)
}

export function formatDisplayDate(iso: string): string {
  const parsed = parseIsoDate(iso)
  if (!parsed) return ''
  const mm = String(parsed.month + 1).padStart(2, '0')
  const dd = String(parsed.day).padStart(2, '0')
  return `${parsed.year}/${mm}/${dd}`
}

export function isDateDisabled(iso: string, minDate?: string, maxDate?: string): boolean {
  if (minDate && ISO_DATE_RE.test(minDate) && iso < minDate) return true
  if (maxDate && ISO_DATE_RE.test(maxDate) && iso > maxDate) return true
  return false
}

export function buildCalendarCells(year: number, month: number, todayIso = getLocalIsoDate()): CalendarCell[] {
  const firstDayOfWeek = new Date(year, month, 1).getDay()
  const cells: CalendarCell[] = []
  for (let i = 0; i < 42; i++) {
    const dayOffset = i - firstDayOfWeek + 1
    const date = new Date(year, month, dayOffset)
    const iso = getLocalIsoDate(date)
    cells.push({
      iso,
      day: date.getDate(),
      inCurrentMonth: date.getMonth() === month && date.getFullYear() === year,
      isToday: iso === todayIso,
    })
  }
  return cells
}

function getWeekdayLabels(locale?: string): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { weekday: 'narrow' })
  // 2023-01-01 is a Sunday
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2023, 0, 1 + i)))
}

function getMonthLabels(locale?: string): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { month: 'short' })
  return Array.from({ length: 12 }, (_, m) => fmt.format(new Date(2023, m, 1)))
}

function shiftIsoDate(iso: string, days: number): string {
  const parsed = parseIsoDate(iso)
  if (!parsed) return getLocalIsoDate()
  return toIsoDate(parsed.year, parsed.month, parsed.day + days)
}

function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const next = new Date(year, month + delta, 1)
  return { year: next.getFullYear(), month: next.getMonth() }
}

function clampPopoverPosition(triggerRect: DOMRect, panelWidth: number, panelHeight: number) {
  const margin = 8
  const gap = 6
  const vw = window.innerWidth
  const vh = window.innerHeight
  let left = triggerRect.left
  if (left + panelWidth > vw - margin) {
    left = Math.max(margin, vw - margin - panelWidth)
  }
  if (left < margin) left = margin

  const spaceBelow = vh - triggerRect.bottom - gap - margin
  const spaceAbove = triggerRect.top - gap - margin
  let top = triggerRect.bottom + gap
  if (panelHeight > spaceBelow && spaceAbove > spaceBelow) {
    top = Math.max(margin, triggerRect.top - gap - panelHeight)
  } else if (top + panelHeight > vh - margin) {
    top = Math.max(margin, vh - margin - panelHeight)
  }
  return { top, left }
}

function supportsPopoverApi(el: HTMLElement | null): el is HTMLElement & { showPopover(): void; hidePopover(): void } {
  return Boolean(el && typeof (el as HTMLElement & { showPopover?: unknown }).showPopover === 'function')
}

export const DATE_PICKER_CSS = `
.lens-date-trigger {
  width: 100%;
  min-height: 42px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, ${cssVar.text} 16%, transparent);
  background: ${cssVar.bg};
  color: ${cssVar.text};
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
  transition: border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
}
.lens-date-trigger:hover:not(:disabled) {
  border-color: color-mix(in srgb, ${cssVar.text} 32%, transparent);
}
.lens-date-trigger[data-open="true"],
.lens-date-trigger:focus-visible {
  outline: none;
  border-color: ${cssVar.accent};
  box-shadow: 0 0 0 3px color-mix(in srgb, ${cssVar.accent} 16%, transparent);
}
.lens-date-trigger[aria-invalid="true"] {
  border-color: ${cssVar.badgeDangerText};
}
.lens-date-trigger:disabled {
  background: ${cssVar.well};
  border-color: ${cssVar.border};
  box-shadow: none;
  opacity: 0.65;
  cursor: not-allowed;
}
.lens-date-trigger-icon {
  flex-shrink: 0;
  color: ${cssVar.text};
  opacity: 0.72;
  transition: color 140ms ease, opacity 140ms ease;
}
.lens-date-trigger:hover:not(:disabled) .lens-date-trigger-icon,
.lens-date-trigger[data-open="true"] .lens-date-trigger-icon {
  color: ${cssVar.accent};
  opacity: 1;
}
.lens-date-trigger:disabled .lens-date-trigger-icon {
  color: ${cssVar.muted};
  opacity: 0.6;
}
.lens-date-time-field {
  min-height: 42px;
  box-sizing: border-box;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, ${cssVar.text} 16%, transparent);
  background: ${cssVar.bg};
  color: ${cssVar.text};
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  font-family: inherit;
  font-size: 14px;
  cursor: pointer;
  flex: 1;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}
.lens-date-time-field:hover:not(:disabled) {
  border-color: color-mix(in srgb, ${cssVar.text} 32%, transparent);
}
.lens-date-time-field:disabled {
  background: ${cssVar.well};
  border-color: ${cssVar.border};
  box-shadow: none;
  opacity: 0.65;
  cursor: not-allowed;
}
.lens-date-time-field::-webkit-calendar-picker-indicator {
  cursor: pointer;
}
.lens-date-popover {
  box-sizing: border-box;
  width: 320px;
  max-width: calc(100vw - 16px);
  padding: 16px;
  margin: 0;
  border-radius: 14px;
  border: 1px solid ${cssVar.border};
  background: ${cssVar.bg};
  color: ${cssVar.text};
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.16), 0 2px 8px rgba(15, 23, 42, 0.08);
  font-family: inherit;
  z-index: 9999;
}
.lens-date-popover::backdrop {
  background: transparent;
}
.lens-date-select {
  appearance: none;
  -webkit-appearance: none;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: ${cssVar.text};
  font-family: inherit;
  font-size: 15px;
  font-weight: 600;
  padding: 5px 8px;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease;
}
.lens-date-select:hover {
  background: ${cssVar.well};
}
.lens-date-select:focus-visible {
  outline: none;
  border-color: ${cssVar.accent};
  box-shadow: 0 0 0 3px color-mix(in srgb, ${cssVar.accent} 16%, transparent);
}
.lens-date-nav-btn {
  width: 36px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: ${cssVar.text};
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.lens-date-nav-btn:hover {
  background: ${cssVar.well};
}
.lens-date-nav-btn:focus-visible {
  outline: 2px solid color-mix(in srgb, ${cssVar.accent} 50%, transparent);
  outline-offset: 1px;
}
.lens-date-day {
  width: 100%;
  height: 40px;
  min-width: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  border: 1.5px solid transparent;
  background: transparent;
  color: ${cssVar.text};
  font-family: inherit;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  padding: 0;
  transition: background-color 100ms ease, border-color 100ms ease, color 100ms ease;
}
.lens-date-day:hover:not(:disabled):not([data-selected="true"]) {
  background: ${cssVar.well};
}
.lens-date-day[data-outside="true"] {
  color: ${cssVar.muted};
  opacity: 0.48;
}
.lens-date-day[data-today="true"]:not([data-selected="true"]) {
  border-color: ${cssVar.accentLine};
  color: ${cssVar.accentLabel};
  font-weight: 600;
}
.lens-date-day[data-selected="true"] {
  background: ${cssVar.accent};
  color: ${cssVar.accentText};
  font-weight: 600;
}
.lens-date-day:focus-visible {
  outline: 2px solid ${cssVar.focusRing};
  outline-offset: 1px;
}
.lens-date-day:disabled {
  opacity: 0.28;
  cursor: not-allowed;
}
.lens-date-footer-btn {
  min-height: 36px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: ${cssVar.accentLabel};
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease;
}
.lens-date-footer-btn[data-muted="true"] {
  color: ${cssVar.muted};
}
.lens-date-footer-btn:hover:not(:disabled) {
  background: ${cssVar.well};
}
.lens-date-footer-btn:focus-visible {
  outline: 2px solid color-mix(in srgb, ${cssVar.accent} 50%, transparent);
  outline-offset: 1px;
}
.lens-date-footer-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
`

export interface LensDateTimeControlProps {
  value?: string
  onChange: (nextValue: string) => void
  label?: string
  enableDate?: boolean
  enableTime?: boolean
  min?: string
  max?: string
  disabled?: boolean
  invalid?: boolean
  validationErrors?: readonly string[]
  accessibilityRef?: (element: Element | null) => void
  validationErrorsRef?: (element: Element | null) => void
  idPrefix?: string
}

const CalendarIcon: React.FC = () => (
  <svg
    className="lens-date-trigger-icon"
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="3" y="4" width="18" height="18" rx="2.5" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </svg>
)

const ChevronIcon: React.FC<{ dir: 'prev' | 'next' }> = ({ dir }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={dir === 'prev' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
  </svg>
)

export const LensDateTimeControl: React.FC<LensDateTimeControlProps> = ({
  value = '',
  onChange,
  label,
  enableDate = true,
  enableTime = false,
  min = '',
  max = '',
  disabled = false,
  invalid = false,
  validationErrors,
  accessibilityRef,
  validationErrorsRef,
  idPrefix,
}) => {
  const t = useLensT()
  const rawValue = typeof value === 'string' ? value : value ? String(value) : ''
  const rawMin = typeof min === 'string' ? min : min ? String(min) : ''
  const rawMax = typeof max === 'string' ? max : max ? String(max) : ''
  const dateValue = normalizeDateTimePart(rawValue, 'date')
  const timeValue = normalizeDateTimePart(rawValue, 'time')
  const minDate = normalizeDateTimePart(rawMin, 'date')
  const maxDate = normalizeDateTimePart(rawMax, 'date')
  const minTime = normalizeDateTimePart(rawMin, 'time')
  const maxTime = normalizeDateTimePart(rawMax, 'time')

  const todayIso = useMemo(() => getLocalIsoDate(), [])
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<{ year: number; month: number }>(() => {
    const initial = parseIsoDate(dateValue) ?? parseIsoDate(todayIso)!
    return { year: initial.year, month: initial.month }
  })
  const [focusedIso, setFocusedIso] = useState<string>(dateValue || todayIso)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const [useNativePopover, setUseNativePopover] = useState(true)

  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)

  const docLocale = typeof document !== 'undefined' ? document.documentElement.lang || undefined : undefined
  const weekdays = useMemo(() => getWeekdayLabels(docLocale), [docLocale])
  const months = useMemo(() => getMonthLabels(docLocale), [docLocale])
  const cells = useMemo(() => buildCalendarCells(view.year, view.month, todayIso), [view.year, view.month, todayIso])

  const yearOptions = useMemo(() => {
    const baseYear = parseIsoDate(todayIso)?.year ?? new Date().getFullYear()
    const minYear = parseIsoDate(minDate)?.year ?? Math.min(baseYear - YEAR_RANGE_PAD, view.year)
    const maxYear = parseIsoDate(maxDate)?.year ?? Math.max(baseYear + YEAR_RANGE_PAD, view.year)
    const out: number[] = []
    for (let y = minYear; y <= maxYear; y++) out.push(y)
    return out
  }, [todayIso, minDate, maxDate, view.year])

  const todayDisabled = isDateDisabled(todayIso, minDate, maxDate)

  const openPicker = () => {
    if (disabled) return
    const anchor = parseIsoDate(dateValue) ?? parseIsoDate(todayIso)!
    setView({ year: anchor.year, month: anchor.month })
    setFocusedIso(dateValue || todayIso)
    setOpen(true)
  }

  const closePicker = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  const commitDate = (iso: string) => {
    if (enableTime) {
      const time = rawValue.includes('T')
        ? rawValue.split('T')[1]
        : rawValue.includes(':')
          ? rawValue
          : '00:00:00'
      onChange(iso ? `${iso}T${time}` : '')
    } else {
      onChange(iso)
    }
    closePicker(true)
  }

  const handleTimeChange = (nextTime: string) => {
    if (!nextTime) {
      onChange(enableDate ? dateValue : '')
      return
    }
    if (enableDate) {
      const date = dateValue || todayIso
      onChange(`${date}T${nextTime}:00`)
    } else {
      onChange(nextTime)
    }
  }

  useLayoutEffect(() => {
    const pop = popoverRef.current
    const trigger = triggerRef.current
    if (!open || !pop || !trigger) return

    const canPopover = supportsPopoverApi(pop)
    setUseNativePopover(canPopover)
    if (canPopover) {
      try {
        if (!pop.matches(':popover-open')) pop.showPopover()
      } catch {
        setUseNativePopover(false)
      }
    }

    const updatePosition = () => {
      const triggerRect = trigger.getBoundingClientRect()
      const panelRect = pop.getBoundingClientRect()
      setPos(clampPopoverPosition(triggerRect, panelRect.width || 320, panelRect.height || 380))
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
      if (canPopover) {
        try {
          if (pop.matches(':popover-open')) pop.hidePopover()
        } catch {
          // Ignore if already detached
        }
      }
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const path = typeof e.composedPath === 'function' ? e.composedPath() : []
      if (
        (popoverRef.current && (path.includes(popoverRef.current) || popoverRef.current.contains(e.target as Node))) ||
        (triggerRef.current && (path.includes(triggerRef.current) || triggerRef.current.contains(e.target as Node)))
      ) {
        return
      }
      closePicker(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        closePicker(true)
      }
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  const handleDayKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, iso: string) => {
    let nextIso: string | null = null
    switch (e.key) {
      case 'ArrowLeft': nextIso = shiftIsoDate(iso, -1); break
      case 'ArrowRight': nextIso = shiftIsoDate(iso, 1); break
      case 'ArrowUp': nextIso = shiftIsoDate(iso, -7); break
      case 'ArrowDown': nextIso = shiftIsoDate(iso, 7); break
      case 'PageUp': {
        const parsed = parseIsoDate(iso)
        if (parsed) {
          const shifted = shiftMonth(parsed.year, parsed.month, e.shiftKey ? -12 : -1)
          const maxDay = new Date(shifted.year, shifted.month + 1, 0).getDate()
          nextIso = toIsoDate(shifted.year, shifted.month, Math.min(parsed.day, maxDay))
        }
        break
      }
      case 'PageDown': {
        const parsed = parseIsoDate(iso)
        if (parsed) {
          const shifted = shiftMonth(parsed.year, parsed.month, e.shiftKey ? 12 : 1)
          const maxDay = new Date(shifted.year, shifted.month + 1, 0).getDate()
          nextIso = toIsoDate(shifted.year, shifted.month, Math.min(parsed.day, maxDay))
        }
        break
      }
      default:
        return
    }
    if (!nextIso) return
    e.preventDefault()
    const parsed = parseIsoDate(nextIso)
    if (parsed) setView({ year: parsed.year, month: parsed.month })
    setFocusedIso(nextIso)
    requestAnimationFrame(() => {
      const target = gridRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${nextIso}"]`)
      target?.focus()
    })
  }

  const displayText = formatDisplayDate(dateValue)
  const isCombined = enableDate && enableTime
  const errorId = idPrefix ? `${idPrefix}-error` : undefined
  const labelId = idPrefix ? `${idPrefix}-label` : undefined
  const dateBtnId = idPrefix ? `${idPrefix}-date` : undefined
  const timeInputId = idPrefix ? `${idPrefix}-time` : undefined
  const hasErrors = Boolean(validationErrors && validationErrors.length > 0)

  const setTriggerNode = (el: HTMLButtonElement | null) => {
    triggerRef.current = el
    if (enableDate) accessibilityRef?.(el)
  }

  const setTimeNode = (el: HTMLInputElement | null) => {
    if (!enableDate) accessibilityRef?.(el)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, width: '100%', position: 'relative' }}>
      <style>{DATE_PICKER_CSS}</style>
      {label && (
        <label
          id={labelId}
          htmlFor={enableDate ? dateBtnId : timeInputId}
          style={{
            fontSize: 13,
            fontWeight: 500,
            color: cssVar.text,
            cursor: disabled ? 'not-allowed' : 'pointer',
          }}
        >
          {label}
        </label>
      )}
      <div
        role={isCombined ? 'group' : undefined}
        aria-labelledby={isCombined && label ? labelId : undefined}
        style={{ display: 'flex', gap: 8, width: '100%' }}
      >
        {enableDate && (
          <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <button
              ref={setTriggerNode}
              id={dateBtnId}
              type="button"
              disabled={disabled}
              className="lens-date-trigger"
              data-open={open ? 'true' : 'false'}
              aria-expanded={open}
              aria-invalid={invalid || hasErrors ? 'true' : undefined}
              aria-describedby={hasErrors ? errorId : undefined}
              onClick={() => (open ? closePicker(false) : openPicker())}
              style={{
                cursor: disabled ? 'not-allowed' : 'pointer',
                ...typography.tabular,
              }}
            >
              <span style={{ color: displayText ? cssVar.text : cssVar.muted }}>
                {displayText || t('date.placeholder')}
              </span>
              <CalendarIcon />
            </button>

            {open && (
              <div
                ref={popoverRef}
                {...({ popover: 'manual' } as Record<string, string>)}
                role="dialog"
                aria-label={label || t('date.placeholder')}
                className="lens-date-popover lens-tab-panel"
                style={
                  useNativePopover
                    ? {
                        position: 'fixed',
                        inset: 'auto',
                        top: pos?.top ?? 0,
                        left: pos?.left ?? 0,
                        visibility: pos ? 'visible' : 'hidden',
                      }
                    : {
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                      }
                }
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <select
                      className="lens-date-select"
                      aria-label={t('date.year')}
                      value={view.year}
                      onChange={e => setView(v => ({ ...v, year: Number(e.target.value) }))}
                    >
                      {yearOptions.map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                    <select
                      className="lens-date-select"
                      aria-label={t('date.month')}
                      value={view.month}
                      onChange={e => setView(v => ({ ...v, month: Number(e.target.value) }))}
                    >
                      {months.map((m, idx) => (
                        <option key={m} value={idx}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <button
                      type="button"
                      className="lens-date-nav-btn lens-btn"
                      aria-label={t('date.prevMonth')}
                      onClick={() => setView(v => shiftMonth(v.year, v.month, -1))}
                    >
                      <ChevronIcon dir="prev" />
                    </button>
                    <button
                      type="button"
                      className="lens-date-nav-btn lens-btn"
                      aria-label={t('date.nextMonth')}
                      onClick={() => setView(v => shiftMonth(v.year, v.month, 1))}
                    >
                      <ChevronIcon dir="next" />
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                    gap: 2,
                    marginBottom: 4,
                    textAlign: 'center',
                    fontSize: 12.5,
                    fontWeight: 500,
                    color: cssVar.muted,
                    lineHeight: '30px',
                  }}
                >
                  {weekdays.map((wd, idx) => (
                    <span key={idx} aria-hidden="true">{wd}</span>
                  ))}
                </div>

                <div
                  ref={gridRef}
                  role="grid"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                    gap: 3,
                  }}
                >
                  {cells.map(cell => {
                    const selected = cell.iso === dateValue
                    const isDisabled = isDateDisabled(cell.iso, minDate, maxDate)
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        data-iso={cell.iso}
                        data-outside={cell.inCurrentMonth ? 'false' : 'true'}
                        data-today={cell.isToday ? 'true' : 'false'}
                        data-selected={selected ? 'true' : 'false'}
                        disabled={isDisabled}
                        tabIndex={cell.iso === focusedIso ? 0 : -1}
                        aria-label={cell.iso}
                        aria-pressed={selected}
                        aria-current={cell.isToday ? 'date' : undefined}
                        className="lens-date-day"
                        onClick={() => commitDate(cell.iso)}
                        onKeyDown={e => handleDayKeyDown(e, cell.iso)}
                      >
                        {cell.day}
                      </button>
                    )
                  })}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: 12,
                    paddingTop: 10,
                    borderTop: `1px solid ${cssVar.border}`,
                  }}
                >
                  <button
                    type="button"
                    data-muted="true"
                    className="lens-date-footer-btn lens-btn"
                    onClick={() => commitDate('')}
                  >
                    {t('date.clear')}
                  </button>
                  <button
                    type="button"
                    disabled={todayDisabled}
                    className="lens-date-footer-btn lens-btn"
                    onClick={() => commitDate(todayIso)}
                  >
                    {t('date.today')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {enableTime && (
          <input
            ref={setTimeNode}
            id={timeInputId}
            type="time"
            disabled={disabled}
            min={minTime || undefined}
            max={maxTime || undefined}
            value={timeValue}
            aria-labelledby={isCombined && label ? labelId : undefined}
            aria-invalid={invalid || hasErrors ? 'true' : undefined}
            aria-describedby={hasErrors ? errorId : undefined}
            className="lens-date-time-field"
            onClick={e => {
              if (!disabled && typeof e.currentTarget.showPicker === 'function') {
                try {
                  e.currentTarget.showPicker()
                } catch {
                  // Ignore browser gesture/state errors
                }
              }
            }}
            onChange={e => handleTimeChange(e.target.value)}
            style={typography.tabular}
          />
        )}
      </div>

      {hasErrors && (
        <div
          ref={validationErrorsRef}
          id={errorId}
          role="alert"
          style={{ fontSize: 12, color: cssVar.badgeDangerText }}
        >
          {validationErrors!.join(' ')}
        </div>
      )}
    </div>
  )
}
