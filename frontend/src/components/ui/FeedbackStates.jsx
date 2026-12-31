import { AlertCircle, Inbox } from 'lucide-react'
import { Button } from './Button'

export function Skeleton({ className = 'h-4 w-full' }) {
  return (
    <div
      aria-hidden="true"
      className={`buyzen-shimmer rounded-[var(--radius-md)] ${className}`}
    />
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-[var(--color-border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-[28px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-[var(--color-text-secondary)]">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  )
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-inset)] px-6 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-brand-soft-border)] bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]">
        <Inbox className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
      </div>
      <h3 className="font-display text-sm font-bold text-[var(--color-text-primary)]">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--color-text-secondary)]">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ title = 'Unable to load data', description, onRetry }) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-danger)]/35 bg-[var(--color-danger-bg)] p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-danger)]"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-bold text-[var(--color-text-primary)]">{title}</p>
          {description && (
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{description}</p>
          )}
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  )
}
