import { createContext, useCallback, useContext, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const push = useCallback(
    (type, message) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev, { id, type, message }])
      window.setTimeout(() => dismiss(id), 4200)
    },
    [dismiss],
  )

  const api = {
    success: (msg) => push('success', msg),
    error: (msg) => push('error', msg),
    info: (msg) => push('info', msg),
  }

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5"
      >
        {toasts.map((toast) => {
          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
                ? AlertCircle
                : Info
          const iconBg =
            toast.type === 'success'
              ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
              : toast.type === 'error'
                ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                : 'bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]'
          const barColor =
            toast.type === 'success'
              ? 'bg-[var(--color-success)]'
              : toast.type === 'error'
                ? 'bg-[var(--color-danger)]'
                : 'bg-[var(--color-brand-primary)]'

          return (
            <div
              key={toast.id}
              role="status"
              className="buyzen-modal-enter pointer-events-auto relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-solid)]/95 p-3.5 text-[var(--color-text-primary)] shadow-[var(--shadow-drawer)] backdrop-blur-xl"
            >
              <div className="flex items-center gap-3">
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <p className="flex-1 text-[13px] font-medium leading-snug">{toast.message}</p>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="cursor-pointer rounded-lg p-1 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div
                aria-hidden="true"
                className={`buyzen-toast-bar absolute right-0 bottom-0 left-0 h-[2.5px] opacity-80 ${barColor}`}
              />
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
