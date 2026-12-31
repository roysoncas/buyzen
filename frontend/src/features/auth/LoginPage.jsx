import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { AlertTriangle, Boxes, Database, Lock, ShieldCheck, Sparkles } from 'lucide-react'
import { isSupabaseConfigured } from '../../lib/supabaseClient'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input, PasswordInput } from '../../components/ui/FormFields'
import { useAuth } from './AuthContext'

export function LoginPage() {
  const { user, staff, loading, signIn } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  if (!loading && user && staff?.is_active) {
    const target = location.state?.from?.pathname || '/admin'
    return <Navigate to={target} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Please enter both your admin email and password.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await signIn(email, password)
    } catch (err) {
      setError(err.message || 'Sign-in failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="buyzen-aurora-shell flex min-h-screen items-center justify-center p-4 sm:p-6">
      <div aria-hidden="true" className="buyzen-aurora-orb buyzen-aurora-orb-1" />
      <div aria-hidden="true" className="buyzen-aurora-orb buyzen-aurora-orb-2" />

      <div className="buyzen-page-enter grid w-full max-w-4xl overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border-strong)] bg-[var(--color-surface-solid)] shadow-[var(--shadow-drawer)] lg:grid-cols-12">
        {/* Left Architectural Showcase Panel */}
        <div className="buyzen-hero-blueprint buyzen-corners hidden flex-col justify-between border-r border-[var(--color-hero-border)] p-9 text-[var(--color-hero-ink)] lg:col-span-6 lg:flex">
          <div>
            <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--color-hero-border)] bg-white px-3 py-1.5">
              <img
                src="/brand/buyzen-logo.png"
                alt="BUYZEN — Shop Smarter. Live Better."
                className="h-7 w-auto object-contain"
              />
            </div>
            <div className="font-mono-tech mt-8 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[#B8FF2C] px-2.5 py-1 text-[10.5px] font-bold tracking-[0.08em] text-[#0B0F17] uppercase">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Commerce Control OS
            </div>
            <h1 className="font-display mt-4 text-3xl font-bold leading-tight text-[var(--color-hero-ink)]">
              Precision Admin for Multi-Brand Electronics
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--color-hero-ink-muted)]">
              Manage catalogue, studio imagery, normalized variants, atomic stock ledgers, and
              role-enforced operations in one architectural console.
            </p>
          </div>

          <div className="buyzen-stagger space-y-2.5">
            {[
              { icon: ShieldCheck, text: 'PostgreSQL Row Level Security across all tables' },
              { icon: Boxes, text: 'Atomic negative-stock-safe inventory adjustments' },
              { icon: Database, text: 'Real-time Supabase Auth, Storage & Audit logs' },
            ].map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.text}
                  className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-hero-border)] bg-[var(--color-hero-card)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-hero-ink)]"
                >
                  <Icon className="h-4 w-4 shrink-0 text-[var(--color-hero-accent-text)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>{item.text}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="flex flex-col justify-center p-6 sm:p-9 lg:col-span-6">
          <div className="mb-6 flex flex-col items-start">
            <div className="mb-4 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white px-3 py-1.5 lg:hidden">
              <img
                src="/brand/buyzen-logo.png"
                alt="BUYZEN"
                className="h-6 w-auto object-contain"
              />
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              Admin Sign In
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Authorized BUYZEN administrators and staff only.
            </p>
          </div>

          {!isSupabaseConfigured && (
            <Card className="mb-4 border-[var(--color-warning)] bg-[var(--color-warning-bg)] p-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-warning)]"
                  aria-hidden="true"
                />
                <div className="text-xs leading-relaxed text-[var(--color-text-primary)]">
                  <p className="font-bold">Supabase environment variables not configured yet</p>
                  <p className="mt-1 text-[var(--color-text-secondary)]">
                    Copy <code className="font-mono">frontend/.env.example</code> to{' '}
                    <code className="font-mono">frontend/.env</code> and add{' '}
                    <code className="font-mono">VITE_SUPABASE_URL</code> +{' '}
                    <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code>.
                  </p>
                </div>
              </div>
            </Card>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Field label="Admin Email" htmlFor="admin-email" required>
              <Input
                id="admin-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@yourdomain.com"
                disabled={!isSupabaseConfigured || submitting}
              />
            </Field>

            <Field label="Password" htmlFor="admin-password" required>
              <PasswordInput
                id="admin-password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your Supabase Auth password"
                disabled={!isSupabaseConfigured || submitting}
              />
            </Field>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[rgba(225,29,72,0.28)] bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-danger)]"
              >
                {error}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              disabled={!isSupabaseConfigured}
              className="mt-2 w-full"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Enter Admin Console
            </Button>
          </form>

          <p className="mt-6 text-xs text-[var(--color-text-muted)]">
            First-time setup? Promote your real Supabase Auth User UID using Section 24 of{' '}
            <code className="font-mono">database_setup.sql</code>.
          </p>
        </div>
      </div>
    </div>
  )
}
