import { Search } from 'lucide-react'

const baseControl =
  'w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-all duration-150 hover:border-[var(--color-border-strong)] focus:border-[var(--color-brand-primary)] focus:ring-4 focus:ring-[var(--color-brand-soft)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60'

export function Field({ label, htmlFor, required = false, hint, error, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label
          htmlFor={htmlFor}
          className="text-xs font-semibold text-[var(--color-text-secondary)]"
        >
          {label}
          {required && <span className="ml-0.5 text-[var(--color-danger)]">*</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="text-[11.5px] text-[var(--color-text-muted)]">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </div>
  )
}

export function Input({ className = '', ...props }) {
  return <input className={`min-h-10 ${baseControl} ${className}`} {...props} />
}

export function Textarea({ className = '', rows = 3, ...props }) {
  return <textarea rows={rows} className={`${baseControl} ${className}`} {...props} />
}

export function Select({ className = '', children, ...props }) {
  return (
    <select className={`min-h-10 cursor-pointer ${baseControl} ${className}`} {...props}>
      {children}
    </select>
  )
}

export function Checkbox({ id, label, checked, onChange, disabled = false }) {
  return (
    <label
      htmlFor={id}
      className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[var(--color-text-primary)] select-none"
    >
      <input
        id={id}
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className="h-4 w-4 rounded border-[var(--color-border-strong)] accent-[var(--color-brand-primary)] transition-transform active:scale-90"
      />
      <span>{label}</span>
    </label>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search…', ariaLabel = 'Search' }) {
  return (
    <div className="relative w-full sm:max-w-xs">
      <Search
        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="min-h-10 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] pr-3.5 pl-10 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-all duration-150 hover:border-[var(--color-border-strong)] focus:border-[var(--color-brand-primary)] focus:ring-4 focus:ring-[var(--color-brand-soft)] focus:outline-none"
      />
    </div>
  )
}
