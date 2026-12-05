import { useCallback } from 'react'

function handleSpotlightMove(e) {
  const rect = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`)
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`)
}

export function Card({ className = '', hover = false, spotlight = true, children }) {
  const onMove = useCallback((e) => {
    if (spotlight) handleSpotlightMove(e)
  }, [spotlight])

  return (
    <div
      onMouseMove={onMove}
      className={[
        'rounded-[20px] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] shadow-[var(--shadow-card)] transition-all duration-300',
        spotlight ? 'buyzen-spotlight-card' : '',
        hover
          ? 'hover:-translate-y-1 hover:border-[var(--color-brand-soft-border)] hover:shadow-[var(--shadow-card-hover)]'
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
    brand: 'bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]',
    success: 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
    warning: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
    danger: 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
    neutral: 'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]',
  }[tone]

  const accentBar = {
    brand: 'from-[#2563eb] to-[#0ea5e9]',
    success: 'from-[#059669] to-[#34d399]',
    warning: 'from-[#d97706] to-[#fbbf24]',
    danger: 'from-[#e11d48] to-[#fb7185]',
    neutral: 'from-slate-400 to-slate-500',
  }[tone]

  return (
    <Card hover className="group p-5">
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r opacity-0 transition-opacity duration-300 group-hover:opacity-100 ${accentBar}`}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-[0.06em] text-[var(--color-text-muted)] uppercase">
            {label}
          </p>
          <p className="tabular-nums mt-2.5 truncate text-[28px] font-extrabold leading-none tracking-tight text-[var(--color-text-primary)]">
            {value}
          </p>
          {hint && (
            <p className="mt-2 truncate text-xs text-[var(--color-text-secondary)]">{hint}</p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-all duration-300 ease-[var(--ease-spring)] group-hover:scale-110 group-hover:-rotate-6 ${iconTone}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
    </Card>
  )
}
