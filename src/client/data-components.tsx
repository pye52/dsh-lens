import React, { useState } from 'react'
import { getSurfaceDraft, updateSurfaceDraft } from './draft-store.js'
import { useLensT } from './locale.js'
import { InlineRichText } from './richtext.js'
import { cssVar, toneColors } from './theme.js'
import { typography } from './typography.js'

export const Sparkline: React.FC<{ values: number[]; color?: string; width?: number; height?: number }> = ({
  values,
  color = cssVar.accent,
  width = 80,
  height = 22,
}) => {
  const nums = values.filter(v => typeof v === 'number' && Number.isFinite(v))
  if (nums.length < 2) return null
  const min = Math.min(...nums)
  const max = Math.max(...nums)
  const span = max - min || 1
  const pad = 2
  const pts = nums.map((v, i) => {
    const x = pad + (i / (nums.length - 1)) * (width - pad * 2)
    const y = height - pad - ((v - min) / span) * (height - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const last = pts[pts.length - 1].split(',')
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
      <polyline fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" points={pts.join(' ')} />
      <circle cx={last[0]} cy={last[1]} r={2.2} fill={color} />
    </svg>
  )
}

export const FullscreenModal: React.FC<{
  title?: string
  open: boolean
  onClose: () => void
  children: React.ReactNode
}> = ({ title, open, onClose, children }) => {
  const t = useLensT()
  if (!open) return null
  return (
    <div
      className="lens-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title ?? t('table.fullscreen')}
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        className="lens-modal-dialog"
        onClick={e => e.stopPropagation()}
        style={{
          width: 'min(1100px, 96vw)',
          maxHeight: '90vh',
          overflow: 'auto',
          borderRadius: 14,
          background: cssVar.bg,
          border: `1px solid ${cssVar.border}`,
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <strong style={{ ...typography.h2, color: cssVar.text }}>{title ?? t('table.fullscreen')}</strong>
          <button
            className="lens-btn lens-btn-ghost"
            type="button"
            onClick={onClose}
            style={{
              padding: '5px 12px', borderRadius: 8,
              border: `1px solid ${cssVar.border}`, background: cssVar.well,
              color: cssVar.muted, fontSize: 12.5, cursor: 'pointer',
            }}
          >
            {t('table.close')}
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export const LensCallout: React.FC<{
  title?: string
  content: string
  tone?: string
}> = ({ title, content, tone = 'info' }) => {
  const palette = toneColors(tone)
  const showDot = tone && tone !== 'neutral'
  const paragraphs = content
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map(p => p.trim())
    .filter(Boolean)
  return (
    <aside
      role="note"
      style={{
        padding: '12px 16px',
        borderRadius: 12,
        background: cssVar.well,
        border: `1px solid ${cssVar.border}`,
        color: cssVar.text,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      {title && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...typography.h3, fontSize: 14, color: cssVar.text }}>
          {showDot && (
            <span
              aria-hidden="true"
              style={{
                width: 6,
                height: 6,
                borderRadius: 999,
                background: palette.text,
                flexShrink: 0,
              }}
            />
          )}
          <span>{title}</span>
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, ...typography.body, lineHeight: 1.68, color: title ? cssVar.muted : cssVar.text }}>
        {paragraphs.length > 0
          ? paragraphs.map((p, idx) => (
              <div key={idx}>
                <InlineRichText text={p} />
              </div>
            ))
          : <InlineRichText text={content} />}
      </div>
    </aside>
  )
}

export const LensProgress: React.FC<{
  value: number
  max?: number
  label?: string
  caption?: string
  variant?: 'bar' | 'ring'
  target?: number
  tone?: string
}> = ({ value, max = 100, label, caption, variant = 'bar', target, tone = 'info' }) => {
  const safeMax = max > 0 ? max : 100
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100))
  const display = caption ?? `${Math.round(pct)}%`
  const color = tone === 'neutral' ? cssVar.accent : toneColors(tone).text

  if (variant === 'ring') {
    const size = 72
    const stroke = 6
    const r = (size - stroke) / 2
    const circ = 2 * Math.PI * r
    const offset = circ - (pct / 100) * circ
    return (
      <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        <div style={{ position: 'relative', width: size, height: size }}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="color-mix(in srgb, var(--lens-text) 8%, transparent)" strokeWidth={stroke} />
            <circle
              className="lens-progress-fill"
              cx={size / 2} cy={size / 2} r={r} fill="none"
              stroke={color} strokeWidth={stroke} strokeLinecap="round"
              strokeDasharray={circ} strokeDashoffset={offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          </svg>
          <span
            style={{
              position: 'absolute', inset: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 13, fontWeight: 600, color: cssVar.text, ...typography.tabular,
            }}
          >
            {display}
          </span>
        </div>
        {label && <span style={{ ...typography.caption, color: cssVar.muted }}>{label}</span>}
      </div>
    )
  }

  const targetPct = typeof target === 'number' ? Math.max(0, Math.min(100, (target / safeMax) * 100)) : null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
      {(label || display) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span style={{ color: cssVar.text, fontSize: 13, fontWeight: 500 }}>{label ?? ''}</span>
          <span style={{ color: cssVar.muted, fontSize: 12.5, ...typography.tabular }}>{display}</span>
        </div>
      )}
      <div
        style={{
          position: 'relative',
          height: 6,
          borderRadius: 999,
          background: 'color-mix(in srgb, var(--lens-text) 8%, transparent)',
          overflow: 'hidden',
        }}
      >
        <div className="lens-progress-fill" style={{ width: `${pct}%`, height: '100%', borderRadius: 999, background: color }} />
        {targetPct !== null && (
          <div
            aria-label={`target ${target}`}
            style={{
              position: 'absolute', top: 0, bottom: 0, left: `${targetPct}%`,
              width: 2, background: cssVar.text, opacity: 0.7,
            }}
          />
        )}
      </div>
    </div>
  )
}

export interface StepItem {
  label: string
  status?: 'done' | 'current' | 'todo' | 'failed'
  detail?: string
}

export const LensSteps: React.FC<{ items: Array<StepItem | string> }> = ({ items }) => {
  const t = useLensT()
  return (
    <div
      style={{
        borderRadius: 12,
        border: `1px solid ${cssVar.border}`,
        background: cssVar.bg,
        padding: '14px 16px',
      }}
    >
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
        {items.map((raw, i) => {
          const item: StepItem = typeof raw === 'string' ? { label: raw, status: 'todo' } : raw
          const status = item.status ?? 'todo'
          const isLast = i === items.length - 1
          const color =
            status === 'done'
              ? cssVar.bg
              : status === 'current'
                ? cssVar.accent
                : status === 'failed'
                  ? cssVar.badgeDangerText
                  : cssVar.muted
          const bg =
            status === 'done'
              ? cssVar.badgeSuccessText
              : status === 'current'
                ? cssVar.accentSoft
                : status === 'failed'
                  ? cssVar.badgeDangerBg
                  : cssVar.well
          const border =
            status === 'done'
              ? '1px solid transparent'
              : status === 'current'
                ? `1.5px solid ${cssVar.accent}`
                : status === 'failed'
                  ? '1px solid color-mix(in srgb, var(--lens-danger) 32%, transparent)'
                  : `1px solid ${cssVar.border}`
          const symbol = status === 'done' ? '✓' : status === 'failed' ? '!' : String(i + 1)
          const statusLabel =
            status === 'done'
              ? t('steps.done')
              : status === 'current'
                ? t('steps.current')
                : status === 'failed'
                  ? t('steps.failed')
                  : t('steps.todo')
          const connectorBg =
            status === 'done'
              ? 'color-mix(in srgb, var(--lens-success) 48%, transparent)'
              : 'color-mix(in srgb, var(--lens-text) 14%, transparent)'
          return (
            <li
              className="lens-step-row"
              key={i}
              style={{
                position: 'relative',
                display: 'flex',
                gap: 12,
                alignItems: 'flex-start',
                padding: isLast ? '4px 6px' : '4px 6px 20px 6px',
              }}
            >
              {!isLast && (
                <span
                  aria-hidden="true"
                  data-lens-step-connector="true"
                  style={{
                    position: 'absolute',
                    left: 17.25,
                    top: 28,
                    bottom: -4,
                    width: 1.5,
                    background: connectorBg,
                  }}
                />
              )}
              <span
                className={status === 'current' ? 'lens-step-current-badge' : undefined}
                style={{
                  position: 'relative',
                  zIndex: 1,
                  width: 24,
                  height: 24,
                  borderRadius: 999,
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 12,
                  fontWeight: 600,
                  background: bg,
                  border,
                  color,
                  boxSizing: 'border-box',
                  ...typography.tabular,
                }}
              >
                {symbol}
              </span>
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  paddingTop: 1,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <span
                    style={{
                      ...typography.body,
                      lineHeight: 1.5,
                      fontWeight: status === 'current' ? 600 : 500,
                      color: status === 'todo' ? cssVar.muted : cssVar.text,
                    }}
                  >
                    {item.label}
                  </span>
                  {status === 'current' ? (
                    <span
                      style={{
                        flexShrink: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: cssVar.accentSoft,
                        color: cssVar.accentLabel,
                        border: '1px solid color-mix(in srgb, var(--lens-primary) 22%, transparent)',
                        fontSize: 11.5,
                        fontWeight: 500,
                        lineHeight: 1.35,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: 999,
                          background: cssVar.accent,
                        }}
                      />
                      {statusLabel}
                    </span>
                  ) : status === 'failed' ? (
                    <span
                      style={{
                        flexShrink: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: cssVar.badgeDangerBg,
                        color: cssVar.badgeDangerText,
                        border: '1px solid color-mix(in srgb, var(--lens-danger) 24%, transparent)',
                        fontSize: 11.5,
                        fontWeight: 500,
                        lineHeight: 1.35,
                      }}
                    >
                      {statusLabel}
                    </span>
                  ) : (
                    <span
                      style={{
                        flexShrink: 0,
                        fontSize: 12,
                        color: cssVar.muted,
                        opacity: status === 'todo' ? 0.75 : 1,
                      }}
                    >
                      {statusLabel}
                    </span>
                  )}
                </div>
                {item.detail && (
                  <span style={{ ...typography.caption, lineHeight: 1.6, color: cssVar.muted }}>
                    <InlineRichText text={item.detail} />
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export interface KeyValueItem {
  label?: string
  key?: string
  value: unknown
  tone?: string
}

export const LensKeyValue: React.FC<{ items: KeyValueItem[] | Record<string, unknown> }> = ({ items }) => {
  const entries: Array<{ label: string; value: string; tone?: string }> = Array.isArray(items)
    ? items.map(item => ({
        label: String(item.label ?? item.key ?? ''),
        value: String(item.value ?? '—'),
        tone: item.tone,
      }))
    : Object.entries(items).map(([k, v]) => ({ label: k, value: String(v ?? '—') }))

  return (
    <dl style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {entries.map((entry, i) => (
        <div
          key={i}
          style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16,
            paddingBottom: i < entries.length - 1 ? 8 : 0,
            paddingTop: i > 0 ? 2 : 0,
            borderBottom: i < entries.length - 1 ? `1px solid ${cssVar.border}` : 'none',
          }}
        >
          <dt style={{ ...typography.caption, color: cssVar.muted, flexShrink: 0 }}>{entry.label}</dt>
          <dd
            style={{
              margin: 0, ...typography.body, fontWeight: 500, textAlign: 'right',
              color: entry.tone ? toneColors(entry.tone).text : cssVar.text,
              ...typography.tabular,
            }}
          >
            <InlineRichText text={entry.value} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

export const LensQuiz: React.FC<{
  surfaceId: string
  nodeId: string
  question: string
  options: string[]
  answer: number | string | Array<number | string>
  explain?: string
}> = ({ surfaceId, nodeId, question, options, answer, explain }) => {
  const t = useLensT()
  const isMulti = Array.isArray(answer)
  const answerIndices = (Array.isArray(answer) ? answer : [answer])
    .map(a => (typeof a === 'number' ? a : options.indexOf(String(a))))
    .filter(i => i >= 0)
    .sort((a, b) => a - b)

  const initial = getSurfaceDraft(surfaceId)?.quiz?.[nodeId]
  const [selected, setSelected] = useState<number[]>(initial?.selected ?? [])
  const [submitted, setSubmitted] = useState<boolean>(initial?.submitted ?? false)

  const persistQuiz = (nextSel: number[], nextSub: boolean) => {
    setSelected(nextSel)
    setSubmitted(nextSub)
    updateSurfaceDraft(surfaceId, cur => ({
      ...cur,
      quiz: { ...(cur.quiz ?? {}), [nodeId]: { selected: nextSel, submitted: nextSub } },
    }))
  }

  const isCorrect =
    submitted &&
    selected.length === answerIndices.length &&
    [...selected].sort((a, b) => a - b).every((v, i) => v === answerIndices[i])

  const handlePick = (idx: number) => {
    if (submitted) return
    if (isMulti) {
      const next = selected.includes(idx) ? selected.filter(i => i !== idx) : [...selected, idx]
      persistQuiz(next, false)
    } else {
      persistQuiz([idx], true)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ ...typography.subtitle, color: cssVar.text }}>
        <InlineRichText text={question} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {options.map((opt, idx) => {
          const picked = selected.includes(idx)
          const rightOption = answerIndices.includes(idx)
          let bg: string = cssVar.well
          let borderColor: string = 'transparent'
          if (submitted && rightOption) {
            bg = cssVar.badgeSuccessBg
            borderColor = cssVar.badgeSuccessText
          } else if (submitted && picked && !rightOption) {
            bg = cssVar.badgeDangerBg
            borderColor = cssVar.badgeDangerText
          } else if (picked) {
            bg = cssVar.accentSoft
            borderColor = cssVar.accent
          }
          return (
            <button
              className="lens-quiz-opt"
              key={idx}
              type="button"
              onClick={() => handlePick(idx)}
              style={{
                textAlign: 'left',
                padding: '10px 14px',
                borderRadius: 10,
                border: `1px solid ${borderColor}`,
                background: bg,
                color: cssVar.text,
                cursor: submitted ? 'default' : 'pointer',
                ...typography.body,
                lineHeight: 1.55,
                fontFamily: 'inherit',
              }}
            >
              <InlineRichText text={opt} />
            </button>
          )
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {isMulti && !submitted && (
          <button
            className="lens-btn lens-btn-primary"
            type="button"
            disabled={selected.length === 0}
            onClick={() => persistQuiz(selected, true)}
            style={{
              padding: '7px 14px', borderRadius: 8, border: 'none',
              background: cssVar.accent, color: cssVar.accentText,
              opacity: selected.length === 0 ? 0.5 : 1,
              cursor: selected.length === 0 ? 'not-allowed' : 'pointer',
              fontSize: 13, fontWeight: 500,
            }}
          >
            {t('quiz.check')}
          </button>
        )}
        {submitted && (
          <div className="lens-tab-panel" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span
              role="status"
              style={{
                fontSize: 13, fontWeight: 600,
                color: isCorrect ? cssVar.badgeSuccessText : cssVar.badgeDangerText,
              }}
            >
              {isCorrect ? `✓ ${t('quiz.correct')}` : `✕ ${t('quiz.incorrect')}`}
            </span>
            {!isCorrect && (
              <button
                className="lens-btn lens-btn-ghost"
                type="button"
                onClick={() => persistQuiz([], false)}
                style={{
                  padding: '4px 10px', borderRadius: 6,
                  border: `1px solid ${cssVar.border}`, background: 'transparent',
                  color: cssVar.muted, fontSize: 12, cursor: 'pointer',
                }}
              >
                {t('quiz.retry')}
              </button>
            )}
          </div>
        )}
      </div>
      {submitted && explain && (
        <div className="lens-tab-panel">
          <LensCallout tone={isCorrect ? 'success' : 'info'} content={explain} />
        </div>
      )}
    </div>
  )
}
