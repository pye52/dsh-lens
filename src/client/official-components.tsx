import React, { useId, useState } from 'react'
import { createComponentImplementation } from '@a2ui/react'
import {
  ButtonApi,
  CheckBoxApi,
  ChoicePickerApi,
  ModalApi,
  SliderApi,
  TabsApi,
  TextApi,
  TextFieldApi,
} from '@a2ui/web_core/v1_0'
import { InlineRichText, RichMarkdownText } from './richtext.js'
import { cssVar, formatStatNumber } from './theme.js'
import { typography } from './typography.js'

const CheckMarkIcon = () => (
  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.5 6.3 5 8.8 9.5 3.6" />
  </svg>
)

const ValidationErrors: React.FC<{
  errors?: readonly string[]
  isValid?: boolean
  errorsRef?: (el: Element | null) => void
}> = ({ errors, isValid, errorsRef }) => {
  if (isValid !== false || !errors?.length) return null
  return (
    <div
      ref={errorsRef}
      role="alert"
      className="lens-tab-panel"
      style={{ fontSize: 12.5, color: cssVar.badgeDangerText, marginTop: 2 }}
    >
      {errors.map((err, i) => (
        <div key={i}>{err}</div>
      ))}
    </div>
  )
}

const flexOf = (weight: unknown): React.CSSProperties =>
  typeof weight === 'number' ? { flex: weight, minWidth: 0 } : {}

export const lensOfficialText = createComponentImplementation(
  TextApi,
  function LensOfficialText({ props }) {
    const text = typeof props.text === 'string' ? props.text : String(props.text ?? '')
    const variant: string = props.variant ?? 'body'
    const flex = flexOf(props.weight)

    if (variant === 'h1' || variant === 'h2') {
      return (
        <div style={{ ...typography.h2, color: cssVar.text, ...flex }}>
          <InlineRichText text={text} />
        </div>
      )
    }
    if (variant === 'h3') {
      return (
        <div style={{ ...typography.h3, color: cssVar.text, ...flex }}>
          <InlineRichText text={text} />
        </div>
      )
    }
    if (variant === 'h4' || variant === 'h5') {
      return (
        <div style={{ ...typography.h3, fontSize: 13.5, color: cssVar.text, ...flex }}>
          <InlineRichText text={text} />
        </div>
      )
    }
    if (variant === 'caption') {
      return (
        <div role="note" style={{ ...typography.caption, color: cssVar.muted, fontStyle: 'normal', ...flex }}>
          <InlineRichText text={text} />
        </div>
      )
    }
    return (
      <div style={{ color: cssVar.text, ...flex }}>
        <RichMarkdownText markdown={text} />
      </div>
    )
  },
)

export const lensOfficialSlider = createComponentImplementation(
  SliderApi,
  function LensOfficialSlider({ props, accessibilityRef, validationErrorsRef }) {
    const inputId = useId()
    const min = typeof props.min === 'number' ? props.min : 0
    const max = typeof props.max === 'number' ? props.max : 100
    const val = typeof props.value === 'number' ? props.value : min
    const steps = 'steps' in props && typeof props.steps === 'number' ? props.steps : undefined
    const stepVal = steps && steps > 0 && max > min ? (max - min) / steps : undefined
    const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0
    const label = typeof props.label === 'string' ? props.label : undefined
    const errors = (props as { validationErrors?: readonly string[] }).validationErrors
    const isValid = (props as { isValid?: boolean }).isValid

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', ...flexOf(props.weight) }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          {label ? (
            <label htmlFor={inputId} style={{ fontSize: 13, fontWeight: 500, color: cssVar.text }}>
              {label}
            </label>
          ) : <span />}
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: cssVar.text,
              ...typography.tabular,
            }}
          >
            {formatStatNumber(val)}
          </span>
        </div>
        <input
          ref={accessibilityRef}
          id={inputId}
          type="range"
          min={min}
          max={max}
          step={stepVal}
          value={val}
          className="lens-range"
          style={{ '--lens-slider-pct': `${pct}%` } as React.CSSProperties}
          onChange={e => props.setValue?.(Number(e.target.value))}
        />
        <ValidationErrors errors={errors} isValid={isValid} errorsRef={validationErrorsRef} />
      </div>
    )
  },
)

export const lensOfficialButton = createComponentImplementation(
  ButtonApi,
  function LensOfficialButton({ props, buildChild, accessibilityRef }) {
    const isDisabled = (props as { isValid?: boolean }).isValid === false
    const variant = props.variant ?? 'default'
    const isPrimary = variant === 'primary'
    const isBorderless = variant === 'borderless'
    return (
      <button
        ref={accessibilityRef}
        type="button"
        disabled={isDisabled}
        className={isPrimary ? 'lens-btn lens-btn-primary' : 'lens-btn lens-btn-ghost'}
        onClick={() => {
          if (!isDisabled) props.action?.()
        }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          padding: isBorderless ? '6px 10px' : '8px 16px',
          borderRadius: 9,
          border: isPrimary || isBorderless ? 'none' : `1px solid ${cssVar.border}`,
          background: isPrimary ? cssVar.accent : isBorderless ? 'transparent' : cssVar.well,
          color: isPrimary ? cssVar.accentText : isBorderless ? cssVar.accent : cssVar.text,
          fontFamily: 'inherit',
          fontSize: 13.5,
          fontWeight: 500,
          lineHeight: 1.4,
          cursor: isDisabled ? 'not-allowed' : 'pointer',
          opacity: isDisabled ? 0.48 : 1,
          ...flexOf(props.weight),
        }}
      >
        {props.child ? buildChild(props.child) : null}
      </button>
    )
  },
)

export const lensOfficialTextField = createComponentImplementation(
  TextFieldApi,
  function LensOfficialTextField({ props, accessibilityRef, validationErrorsRef }) {
    const inputId = useId()
    const value = typeof props.value === 'string' ? props.value : props.value == null ? '' : String(props.value)
    const label = typeof props.label === 'string' ? props.label : undefined
    const placeholder = 'placeholder' in props && typeof props.placeholder === 'string' ? props.placeholder : undefined
    const variant = props.variant ?? 'shortText'
    const errors = (props as { validationErrors?: readonly string[] }).validationErrors
    const isValid = (props as { isValid?: boolean }).isValid

    const inputStyle: React.CSSProperties = {
      boxSizing: 'border-box',
      width: '100%',
      padding: '9px 12px',
      borderRadius: 10,
      border: `1px solid ${isValid === false ? cssVar.badgeDangerText : cssVar.border}`,
      background: cssVar.bg,
      color: cssVar.text,
      fontFamily: 'inherit',
      fontSize: 13.5,
      lineHeight: 1.5,
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, width: '100%', ...flexOf(props.weight) }}>
        {label && (
          <label htmlFor={inputId} style={{ fontSize: 13, fontWeight: 500, color: cssVar.text }}>
            {label}
          </label>
        )}
        {variant === 'longText' ? (
          <textarea
            ref={accessibilityRef}
            id={inputId}
            rows={3}
            className="lens-input"
            value={value}
            placeholder={placeholder}
            style={{ ...inputStyle, resize: 'vertical' }}
            onChange={e => props.setValue?.(e.target.value)}
          />
        ) : (
          <input
            ref={accessibilityRef}
            id={inputId}
            type={variant === 'number' ? 'number' : 'text'}
            className="lens-input"
            value={value}
            placeholder={placeholder}
            style={inputStyle}
            onChange={e => props.setValue?.(e.target.value)}
          />
        )}
        <ValidationErrors errors={errors} isValid={isValid} errorsRef={validationErrorsRef} />
      </div>
    )
  },
)

export const lensOfficialCheckBox = createComponentImplementation(
  CheckBoxApi,
  function LensOfficialCheckBox({ props, accessibilityRef, validationErrorsRef }) {
    const inputId = useId()
    const checked = Boolean(props.value)
    const label = typeof props.label === 'string' ? props.label : ''
    const errors = (props as { validationErrors?: readonly string[] }).validationErrors
    const isValid = (props as { isValid?: boolean }).isValid

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, ...flexOf(props.weight) }}>
        <label
          htmlFor={inputId}
          className="lens-check"
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '9px 12px',
            borderRadius: 10,
            background: checked ? cssVar.accentSoft : cssVar.well,
            border: `1px solid ${isValid === false ? cssVar.badgeDangerText : checked ? cssVar.accent : 'transparent'}`,
            cursor: 'pointer',
            userSelect: 'none',
          }}
        >
          <input
            ref={accessibilityRef}
            id={inputId}
            type="checkbox"
            checked={checked}
            onChange={e => props.setValue?.(e.target.checked)}
            style={{
              position: 'absolute',
              opacity: 0,
              width: 1,
              height: 1,
              margin: 0,
              pointerEvents: 'none',
            }}
          />
          <span
            aria-hidden="true"
            className="lens-checkbox-box"
            style={{
              background: checked ? cssVar.accent : cssVar.bg,
              border: `1.5px solid ${checked ? cssVar.accent : 'color-mix(in srgb, var(--lens-text) 24%, transparent)'}`,
              color: cssVar.accentText,
            }}
          >
            {checked && <CheckMarkIcon />}
          </span>
          <span style={{ fontSize: 13.5, lineHeight: 1.5, color: cssVar.text }}>{label}</span>
        </label>
        <ValidationErrors errors={errors} isValid={isValid} errorsRef={validationErrorsRef} />
      </div>
    )
  },
)

export const lensOfficialChoicePicker = createComponentImplementation(
  ChoicePickerApi,
  function LensOfficialChoicePicker({ props, accessibilityRef, validationErrorsRef }) {
    const [filter, setFilter] = useState('')
    const rawVal = props.value
    const selected: string[] = Array.isArray(rawVal)
      ? rawVal.map(String)
      : typeof rawVal === 'string' && rawVal
        ? [rawVal]
        : []
    const isMulti = props.variant === 'multipleSelection'
    const isChips = props.displayStyle === 'chips'
    const label = typeof props.label === 'string' ? props.label : undefined
    const errors = (props as { validationErrors?: readonly string[] }).validationErrors
    const isValid = (props as { isValid?: boolean }).isValid

    const options = (Array.isArray(props.options) ? props.options : []).filter(opt => {
      if (!props.filterable || !filter.trim()) return true
      return String(opt.label ?? '').toLowerCase().includes(filter.trim().toLowerCase())
    })

    const toggle = (val: string) => {
      if (isMulti) {
        props.setValue?.(selected.includes(val) ? selected.filter(v => v !== val) : [...selected, val])
      } else {
        props.setValue?.([val])
      }
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%', ...flexOf(props.weight) }}>
        {label && <span style={{ fontSize: 13, fontWeight: 500, color: cssVar.text }}>{label}</span>}
        {props.filterable && (
          <input
            type="search"
            className="lens-input"
            value={filter}
            placeholder="Filter options…"
            onChange={e => setFilter(e.target.value)}
            style={{
              boxSizing: 'border-box',
              width: '100%',
              padding: '7px 10px',
              borderRadius: 9,
              border: `1px solid ${cssVar.border}`,
              background: cssVar.bg,
              color: cssVar.text,
              fontFamily: 'inherit',
              fontSize: 13,
            }}
          />
        )}
        <div
          ref={accessibilityRef}
          role={!isChips && !isMulti ? 'radiogroup' : 'group'}
          style={{
            display: 'flex',
            flexDirection: isChips ? 'row' : 'column',
            flexWrap: isChips ? 'wrap' : 'nowrap',
            gap: 6,
          }}
        >
          {options.map(opt => {
            const val = String(opt.value ?? '')
            const on = selected.includes(val)
            const optLabel = typeof opt.label === 'string' ? opt.label : String(opt.label ?? '')
            if (isChips) {
              return (
                <button
                  key={val}
                  type="button"
                  aria-pressed={on}
                  className="lens-choice"
                  onClick={() => toggle(val)}
                  style={{
                    padding: '6px 13px',
                    borderRadius: 999,
                    border: `1px solid ${on ? cssVar.accent : cssVar.border}`,
                    background: on ? cssVar.accentSoft : cssVar.bg,
                    color: on ? cssVar.accentLabel : cssVar.text,
                    fontFamily: 'inherit',
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  {optLabel}
                </button>
              )
            }
            return (
              <button
                key={val}
                type="button"
                aria-pressed={on}
                className="lens-choice"
                onClick={() => toggle(val)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  textAlign: 'left',
                  padding: '9px 12px',
                  borderRadius: 10,
                  border: `1px solid ${on ? cssVar.accent : cssVar.border}`,
                  background: on ? cssVar.accentSoft : cssVar.bg,
                  color: cssVar.text,
                  fontFamily: 'inherit',
                  fontSize: 13.5,
                  fontWeight: on ? 500 : 400,
                  cursor: 'pointer',
                }}
              >
                {isMulti ? (
                  <span
                    aria-hidden="true"
                    className="lens-checkbox-box"
                    style={{
                      background: on ? cssVar.accent : cssVar.bg,
                      border: `1.5px solid ${on ? cssVar.accent : 'color-mix(in srgb, var(--lens-text) 24%, transparent)'}`,
                      color: cssVar.accentText,
                    }}
                  >
                    {on && <CheckMarkIcon />}
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="lens-radio-dot"
                    style={{
                      border: `1.5px solid ${on ? cssVar.accent : 'color-mix(in srgb, var(--lens-text) 24%, transparent)'}`,
                      background: cssVar.bg,
                    }}
                  >
                    {on && <span style={{ background: cssVar.accent }} />}
                  </span>
                )}
                <span>{optLabel}</span>
              </button>
            )
          })}
        </div>
        <ValidationErrors errors={errors} isValid={isValid} errorsRef={validationErrorsRef} />
      </div>
    )
  },
)

export const lensOfficialTabs = createComponentImplementation(
  TabsApi,
  function LensOfficialTabs({ props, buildChild }) {
    const [active, setActive] = useState(0)
    const tabs = Array.isArray(props.tabs) ? props.tabs : []
    const current = tabs[active] ?? tabs[0]
    return (
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', ...flexOf(props.weight) }}>
        <div
          role="tablist"
          style={{
            display: 'flex',
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            gap: 4,
            borderBottom: `1px solid ${cssVar.border}`,
            marginBottom: 12,
          }}
        >
          {tabs.map((tab, idx) => {
            const selected = idx === active
            const title = typeof tab.title === 'string' ? tab.title : String(tab.title ?? idx + 1)
            return (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={selected}
                className="lens-tab"
                onClick={() => setActive(idx)}
                style={{
                  padding: '7px 12px',
                  border: 'none',
                  borderBottom: `2px solid ${selected ? cssVar.accent : 'transparent'}`,
                  borderRadius: '6px 6px 0 0',
                  marginBottom: -1,
                  background: 'transparent',
                  color: selected ? cssVar.accent : cssVar.muted,
                  fontFamily: 'inherit',
                  fontSize: typography.tab.fontSize,
                  fontWeight: selected ? typography.activeTabWeight : typography.tab.fontWeight,
                  cursor: 'pointer',
                }}
              >
                {title}
              </button>
            )
          })}
        </div>
        {current?.child && (
          <div key={active} className="lens-tab-panel">
            {buildChild(current.child)}
          </div>
        )}
      </div>
    )
  },
)

export const lensOfficialModal = createComponentImplementation(
  ModalApi,
  function LensOfficialModal({ props, buildChild }) {
    const [open, setOpen] = useState(false)
    return (
      <>
        <div
          onClick={() => setOpen(true)}
          style={{ display: 'inline-block', cursor: 'pointer', ...flexOf(props.weight) }}
        >
          {props.trigger ? buildChild(props.trigger) : null}
        </div>
        {open && (
          <div
            className="lens-modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              background: 'rgba(15, 23, 42, 0.48)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <div
              className="lens-modal-dialog"
              onClick={e => e.stopPropagation()}
              style={{
                position: 'relative',
                minWidth: 280,
                maxWidth: 'min(720px, 94vw)',
                maxHeight: '86vh',
                overflow: 'auto',
                borderRadius: 14,
                background: cssVar.bg,
                border: `1px solid ${cssVar.border}`,
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <button
                type="button"
                className="lens-btn lens-btn-ghost"
                aria-label="Close"
                onClick={() => setOpen(false)}
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  border: `1px solid ${cssVar.border}`,
                  background: cssVar.well,
                  color: cssVar.muted,
                  fontSize: 15,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                ×
              </button>
              {props.content ? buildChild(props.content) : null}
            </div>
          </div>
        )}
      </>
    )
  },
)

export const LENS_OFFICIAL_BASIC_COMPONENTS = [
  lensOfficialText,
  lensOfficialSlider,
  lensOfficialButton,
  lensOfficialTextField,
  lensOfficialCheckBox,
  lensOfficialChoicePicker,
  lensOfficialTabs,
  lensOfficialModal,
]
