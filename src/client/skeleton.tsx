import React from 'react'
import type { LensHintType } from '../shared/types.js'
import { cssVar } from './theme.js'
import { useLensT } from './locale.js'

export const LENS_MOTION_CSS = `
@keyframes dsh-lens-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
@keyframes dsh-lens-pulse {
  0%, 100% { opacity: 0.45; transform: scale(0.9); }
  50% { opacity: 1; transform: scale(1.08); }
}
.dsh-lens-shimmer {
  background: linear-gradient(90deg, ${cssVar.well} 25%, ${cssVar.shimmer} 50%, ${cssVar.well} 75%);
  background-size: 200% 100%;
  animation: dsh-lens-shimmer 1.5s ease-in-out infinite;
}
.dsh-lens-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: ${cssVar.accent};
  flex-shrink: 0;
  animation: dsh-lens-pulse 1.4s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .dsh-lens-shimmer,
  .dsh-lens-status-dot {
    animation: none;
  }
}
`

const barStyle = (width: string, height = 12, delayMs = 0): React.CSSProperties => ({
  width,
  height,
  borderRadius: 6,
  animationDelay: delayMs ? `${delayMs}ms` : undefined,
})

/**
 * Hint-aware animated shimmer skeleton displayed while waiting for the first A2UI frame.
 */
export const LensSkeleton: React.FC<{ hint?: LensHintType; statusLabel?: string }> = ({ hint = 'auto', statusLabel }) => {
  const t = useLensT()
  const label = statusLabel ?? t('surface.building')
  return (
    <div
      role="status"
      aria-label={label}
      data-lens-skeleton={hint}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: '14px 16px',
        borderRadius: 12,
        border: `1px solid ${cssVar.border}`,
        background: cssVar.bg,
      }}
    >
      <style>{LENS_MOTION_CSS}</style>
      <div className="dsh-lens-shimmer" style={barStyle('42%', 14, 0)} />
      {hint === 'table' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="dsh-lens-shimmer" style={barStyle('100%', 28, 90)} />
          <div className="dsh-lens-shimmer" style={barStyle('100%', 20, 150)} />
          <div className="dsh-lens-shimmer" style={barStyle('100%', 20, 210)} />
          <div className="dsh-lens-shimmer" style={barStyle('92%', 20, 270)} />
        </div>
      )}
      {hint === 'chart' && (
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 110, paddingTop: 12 }}>
          {[42, 76, 58, 92, 64, 84].map((pct, i) => (
            <div key={i} className="dsh-lens-shimmer" style={{ flex: 1, height: `${pct}%`, borderRadius: 6, animationDelay: `${i * 75}ms` }} />
          ))}
        </div>
      )}
      {hint === 'form' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="dsh-lens-shimmer" style={barStyle('100%', 34, 90)} />
          <div className="dsh-lens-shimmer" style={barStyle('100%', 34, 180)} />
          <div className="dsh-lens-shimmer" style={barStyle('32%', 32, 270)} />
        </div>
      )}
      {hint === 'cards' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
          <div className="dsh-lens-shimmer" style={barStyle('100%', 84, 90)} />
          <div className="dsh-lens-shimmer" style={barStyle('100%', 84, 180)} />
        </div>
      )}
      {hint === 'checklist' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {['72%', '64%', '80%'].map((w, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div className="dsh-lens-shimmer" style={barStyle('16px', 16, i * 80)} />
              <div className="dsh-lens-shimmer" style={barStyle(w, 14, i * 80 + 40)} />
            </div>
          ))}
        </div>
      )}
      {hint === 'auto' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10 }}>
            <div className="dsh-lens-shimmer" style={barStyle('100%', 48, 90)} />
            <div className="dsh-lens-shimmer" style={barStyle('100%', 48, 160)} />
          </div>
          <div className="dsh-lens-shimmer" style={barStyle('100%', 72, 230)} />
        </>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: cssVar.muted }}>
        <span className="dsh-lens-status-dot" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  )
}
