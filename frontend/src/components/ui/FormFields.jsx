import { useState } from 'react'
import { Eye, EyeOff, Search } from 'lucide-react'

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

export function PasswordInput({ className = '', disabled = false, ...props }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={`min-h-10 pr-11 ${baseControl} ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        disabled={disabled}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        title={visible ? 'Hide password' : 'Show password'}
        className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  )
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

export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
  ariaLabel,
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={ariaLabel || label || 'Toggle'}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className="inline-flex cursor-pointer items-center gap-2 select-none disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${
          checked ? 'bg-[var(--color-brand-primary)]' : 'bg-[var(--color-border-strong)]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
            checked ? 'translate-x-4.5' : 'translate-x-0.5'
          }`}
        />
      </span>
      {label && <span className="text-xs font-semibold text-[var(--color-text-secondary)]">{label}</span>}
    </button>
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
