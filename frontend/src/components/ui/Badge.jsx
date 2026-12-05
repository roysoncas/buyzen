const TONE_STYLES = {
  neutral:
    'bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] border-[var(--color-border)]',
  brand:
    'bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)] border-[var(--color-brand-soft-border)]',
  success:
    'bg-[var(--color-success-bg)] text-[var(--color-success)] border-transparent',
  warning:
    'bg-[var(--color-warning-bg)] text-[var(--color-warning)] border-transparent',
  danger:
    'bg-[var(--color-danger-bg)] text-[var(--color-danger)] border-transparent',
}

const DOT_STYLES = {
  neutral: 'bg-[var(--color-text-muted)]',
  brand: 'bg-[var(--color-brand-primary)]',
  success: 'bg-[var(--color-success)]',
  warning: 'bg-[var(--color-warning)]',
  danger: 'bg-[var(--color-danger)]',
}

export function Badge({ tone = 'neutral', dot = false, className = '', children }) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap transition-colors',
        TONE_STYLES[tone] || TONE_STYLES.neutral,
        className,
      ].join(' ')}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[tone] || DOT_STYLES.neutral}`}
        />
      )}
      {children}
    </span>
  )
}
