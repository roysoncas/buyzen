import { Loader2 } from 'lucide-react'

const VARIANT_STYLES = {
  primary:
    'bg-[var(--color-signal-lime)] text-[var(--color-signal-lime-ink)] border border-[var(--color-signal-lime)] hover:bg-[var(--color-signal-lime-hover)] hover:border-[var(--color-signal-lime-hover)] hover:-translate-y-0.5',
  amber:
    'bg-[var(--color-signal-amber)] text-[var(--color-signal-amber-ink)] border border-[var(--color-signal-amber)] hover:bg-[var(--color-signal-amber-hover)] hover:-translate-y-0.5',
  secondary:
    'bg-[var(--color-surface-solid)] text-[var(--color-text-primary)] border border-[var(--color-border-strong)] hover:border-[var(--color-brand-primary)] hover:bg-[var(--color-brand-soft)] hover:-translate-y-0.5',
  dark:
    'bg-[var(--color-surface-inset)] text-[var(--color-text-primary)] border border-[var(--color-border-strong)] hover:bg-[var(--color-signal-lime)] hover:text-[var(--color-signal-lime-ink)] hover:border-[var(--color-signal-lime)]',
  danger:
    'bg-[var(--color-danger)] text-white hover:opacity-90 border border-transparent',
  ghost:
    'bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-brand-primary)] border border-transparent',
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
        'inline-flex cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] font-bold leading-none tracking-[-0.01em]',
        'transition-[transform,background-color,border-color,color,opacity] duration-150 ease-[var(--ease-standard)] active:scale-[0.985]',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:active:scale-100',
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
