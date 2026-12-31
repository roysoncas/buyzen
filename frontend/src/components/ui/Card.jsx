import { useCallback } from 'react'

function handleSpotlightMove(e) {
  const rect = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`)
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`)
}

export function Card({ className = '', hover = false, spotlight = false, children }) {
  const onMove = useCallback(
    (e) => {
      if (spotlight) handleSpotlightMove(e)
    },
    [spotlight],
  )

  return (
    <div
      onMouseMove={onMove}
      className={[
        'rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] shadow-[var(--shadow-card)]',
        'transition-[transform,border-color,box-shadow] duration-200 ease-[var(--ease-standard)]',
        spotlight ? 'buyzen-spotlight-card' : '',
        hover
          ? 'hover:-translate-y-0.5 hover:border-[var(--color-brand-soft-border)] hover:shadow-[var(--shadow-card-hover)]'
          : '',
        className,
      ].join(' ')}
    >
      {children}
    </div>
  )
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'brand' }) {
  const iconTone = {
    brand: 'bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)] border-[var(--color-brand-soft-border)]',
    success: 'bg-[var(--color-success-bg)] text-[var(--color-success)] border-transparent',
    warning: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)] border-transparent',
    danger: 'bg-[var(--color-danger-bg)] text-[var(--color-danger)] border-transparent',
    neutral: 'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] border-[var(--color-border)]',
  }[tone]

  const accentBar = {
    brand: 'bg-[var(--color-signal-lime)]',
    success: 'bg-[var(--color-signal-lime)]',
    warning: 'bg-[var(--color-signal-amber)]',
    danger: 'bg-[var(--color-danger)]',
    neutral: 'bg-[var(--color-text-muted)]',
  }[tone]

  return (
    <Card hover className="group relative overflow-hidden p-5">
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[2px] origin-left scale-x-0 transition-transform duration-250 ease-[var(--ease-standard)] group-hover:scale-x-100 ${accentBar}`}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono-tech text-[10.5px] font-semibold tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
            {label}
          </p>
          <p className="font-display tabular-nums mt-2.5 truncate text-[28px] font-bold leading-none tracking-tight text-[var(--color-text-primary)]">
            {value}
          </p>
          {hint && (
            <p className="mt-2 truncate text-xs text-[var(--color-text-secondary)]">{hint}</p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border ${iconTone}`}
          >
            <Icon className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
          </div>
        )}
      </div>
    </Card>
  )
}
