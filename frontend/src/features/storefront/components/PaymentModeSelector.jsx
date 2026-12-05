import {
  Banknote,
  CalendarClock,
  CreditCard,
  Landmark,
  Layers,
  Smartphone,
  Wallet,
} from 'lucide-react'
import { RAZORPAY_PAYMENT_MODES } from '../../../lib/razorpayService'

const MODE_ICON = {
  all: Layers,
  upi: Smartphone,
  card: CreditCard,
  netbanking: Landmark,
  wallet: Wallet,
  emi: CalendarClock,
  cod: Banknote,
}

export function PaymentModeSelector({
  value,
  onChange,
  includeCod = true,
  compact = false,
}) {
  const modes = includeCod
    ? RAZORPAY_PAYMENT_MODES
    : RAZORPAY_PAYMENT_MODES.filter((m) => m.isOnline)

  return (
    <div className={`grid gap-2.5 ${compact ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
      {modes.map((mode) => {
        const Icon = MODE_ICON[mode.id] || CreditCard
        const selected = value === mode.id
        return (
          <button
            key={mode.id}
            type="button"
            onClick={() => onChange(mode.id)}
            aria-pressed={selected}
            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-left transition-all ${
              selected
                ? 'border-[var(--color-brand-primary)] bg-[var(--color-brand-soft)]/60 shadow-xs'
                : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)]/50 hover:border-[var(--color-brand-primary)]/45'
            }`}
          >
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                selected
                  ? 'bg-[var(--color-brand-primary)] text-white'
                  : 'bg-[var(--color-surface-solid)] text-[var(--color-text-secondary)]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-xs font-extrabold text-[var(--color-text-primary)]">
                  {mode.label}
                </span>
                {mode.badge && (
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      selected
                        ? 'bg-[var(--color-brand-primary)] text-white'
                        : 'bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]'
                    }`}
                  >
                    {mode.badge}
                  </span>
                )}
              </div>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--color-text-muted)]">
                {mode.subtitle}
              </p>
            </div>
          </button>
        )
      })}
    </div>
  )
}
