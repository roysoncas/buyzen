import { Loader2 } from 'lucide-react'

const VARIANT_STYLES = {
  primary:
    'buyzen-btn-sheen bg-gradient-to-r from-[#2563eb] to-[#0ea5e9] text-white border border-transparent shadow-[0_8px_20px_-6px_rgba(37,99,235,0.55)] hover:shadow-[0_12px_26px_-6px_rgba(37,99,235,0.65)] hover:-translate-y-0.5',
  secondary:
    'bg-[var(--color-surface-solid)]/90 text-[var(--color-text-primary)] border border-[var(--color-border)] hover:border-[var(--color-brand-soft-border)] hover:bg-[var(--color-brand-soft)] hover:-translate-y-0.5',
  dark:
    'buyzen-btn-sheen bg-[var(--color-brand-navy)] text-white hover:bg-[var(--color-brand-deep)] border border-transparent',
  danger:
    'bg-[var(--color-danger)] text-white hover:opacity-90 border border-transparent shadow-xs',
  ghost:
    'bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-brand-primary)] border border-transparent',
}

const SIZE_STYLES = {
  sm: 'min-h-8.5 px-3.5 text-xs',
  md: 'min-h-10 px-4.5 text-[13.5px]',
  lg: 'min-h-11 px-5.5 text-sm',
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
        'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold leading-none',
        'transition-all duration-200 ease-[var(--ease-spring)] active:scale-[0.96]',
        'disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 disabled:active:scale-100',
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
