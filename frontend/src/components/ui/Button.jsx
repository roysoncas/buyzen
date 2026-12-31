import { Loader2 } from 'lucide-react'

const VARIANT_STYLES = {
  primary:
    'bg-[var(--color-signal-lime)] text-[#111412] border border-[var(--color-signal-lime)] hover:bg-[var(--color-cta-invert-bg)] hover:border-[var(--color-cta-invert-bg)] hover:text-[var(--color-cta-invert-ink)]',
  amber:
    'bg-[var(--color-signal-amber)] text-[#111412] border border-[var(--color-signal-amber)] hover:bg-[var(--color-signal-amber-hover)] hover:border-[var(--color-signal-amber-hover)]',
  secondary:
    'bg-[var(--color-surface-solid)] text-[var(--color-text-primary)] border border-[var(--color-border-strong)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-btn-secondary-hover)]',
  dark:
    'bg-[var(--color-surface-inset)] text-[var(--color-text-primary)] border border-[var(--color-border-strong)] hover:bg-[var(--color-cta-invert-bg)] hover:text-[var(--color-cta-invert-ink)] hover:border-[var(--color-cta-invert-bg)]',
  danger:
    'bg-[var(--color-danger)] text-white hover:opacity-90 border border-transparent',
  ghost:
    'bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-pill-hover)] hover:text-[var(--color-text-primary)] border border-transparent',
}

const SIZE_STYLES = {
  sm: 'min-h-8.5 px-3.5 text-xs',
  md: 'min-h-10 px-4.5 text-[13px]',
  lg: 'min-h-11 px-6 text-sm',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  children,
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[
        'buyzen-mi-btn inline-flex cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] font-bold leading-none tracking-[-0.01em]',
        'transition-[transform,background-color,border-color,color,opacity] duration-200 ease-[var(--ease-standard)] active:scale-[0.98]',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
        VARIANT_STYLES[variant] || VARIANT_STYLES.primary,
        SIZE_STYLES[size] || SIZE_STYLES.md,
        className,
      ].join(' ')}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}
