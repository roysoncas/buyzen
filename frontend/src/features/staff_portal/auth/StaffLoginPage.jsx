import { useState } from 'react'
import { AlertTriangle, Briefcase, ClipboardCheck, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Field, Input } from '../../../components/ui/FormFields'
import { formatSupabaseError, getAppUrl, isSupabaseConfigured, supabase } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'

export function StaffLoginPage() {
  const { user, isActiveStaff, loading, signIn } = useAuth()
  const location = useLocation()

  const [mode, setMode] = useState('signin') // 'signin' | 'forgot'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)

  if (!loading && user && isActiveStaff) {
    const target = location.state?.from?.pathname || '/staff'
    return <Navigate to={target} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email.trim()) {
      setError('Please enter your staff email address.')
      return
    }
    setSubmitting(true)
    setError(null)
    setMessage(null)
    try {
      if (mode === 'signin') {
        if (!password) throw new Error('Please enter your password.')
        await signIn(email, password)
      } else {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${getAppUrl()}/reset-password`,
        })
        if (resetErr) throw resetErr
        setMessage('Password reset instructions sent if this staff email is registered.')
      }
    } catch (err) {
      setError(formatSupabaseError(err, err.message || 'Sign-in failed.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="buyzen-aurora-shell flex min-h-screen items-center justify-center p-4 sm:p-6">
      <div aria-hidden="true" className="buyzen-aurora-orb buyzen-aurora-orb-1" />
      <div aria-hidden="true" className="buyzen-aurora-orb buyzen-aurora-orb-2" />

      <div className="buyzen-page-enter grid w-full max-w-4xl overflow-hidden rounded-[28px] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-drawer)] backdrop-blur-xl lg:grid-cols-12">
        <div className="buyzen-bento-hero hidden flex-col justify-between p-9 text-white lg:col-span-6 lg:flex">
          <div>
            <div className="inline-flex rounded-2xl bg-white px-3.5 py-2 shadow-md">
              <img src="/brand/buyzen-logo.png" alt="BUYZEN" className="h-8 w-auto object-contain" />
            </div>
            <div className="mt-8 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-sky-200 uppercase">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Staff Operations Workspace
            </div>
            <h1 className="buyzen-gradient-text mt-4 text-3xl font-extrabold leading-tight">
              Role-Enforced Operations Portal
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Dedicated portal for BUYZEN Product, Order, Delivery, Support, and Accounts teams—strictly
              scoped by PostgreSQL RLS and individual permissions.
            </p>
          </div>

          <div className="buyzen-stagger space-y-2.5">
            {[
              { icon: ShieldCheck, text: 'Granular role & individual override permissions' },
              { icon: ClipboardCheck, text: 'Assigned tasks, support cases & delivery queues' },
              { icon: Briefcase, text: 'Full operational audit trail & real work summaries' },
            ].map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.text}
                  className="flex items-center gap-3 rounded-2xl border border-white/12 bg-white/8 px-3.5 py-2.5 text-xs font-medium text-sky-100 backdrop-blur-sm"
                >
                  <Icon className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                  <span>{item.text}</span>
                </div>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col justify-center p-6 sm:p-9 lg:col-span-6">
          <div className="mb-6">
            <div className="mb-4 inline-flex rounded-2xl border border-[var(--color-border)] bg-white px-3.5 py-2 shadow-xs lg:hidden">
              <img src="/brand/buyzen-logo.png" alt="BUYZEN" className="h-7 w-auto object-contain" />
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--color-text-primary)]">
              {mode === 'signin' ? 'Staff Sign In' : 'Reset Staff Password'}
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Authorized BUYZEN employees only. Staff accounts are provisioned by administrators.
            </p>
          </div>

          {!isSupabaseConfigured && (
            <Card className="mb-4 border-[var(--color-warning)] bg-[var(--color-warning-bg)] p-4">
              <div className="flex items-start gap-2 text-xs">
                <AlertTriangle className="mt-0.5 h-4 w-4 text-[var(--color-warning)]" />
                <span>Supabase environment variables are not configured.</span>
              </div>
            </Card>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Field label="Work Email" htmlFor="stf-email" required>
              <Input
                id="stf-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@yourdomain.com"
                disabled={!isSupabaseConfigured || submitting}
              />
            </Field>

            {mode === 'signin' && (
              <Field label="Password" htmlFor="stf-password" required>
                <Input
                  id="stf-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your Supabase Auth password"
                  disabled={!isSupabaseConfigured || submitting}
                />
              </Field>
            )}

            {error && (
              <div role="alert" className="rounded-xl bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-danger)]">
                {error}
              </div>
            )}
            {message && (
              <div role="status" className="rounded-xl bg-[var(--color-success-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-success)]">
                {message}
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
              {mode === 'signin' ? (
                <>
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  Enter Staff Portal
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  Send Recovery Link
                </>
              )}
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode((m) => (m === 'signin' ? 'forgot' : 'signin'))
                setError(null)
                setMessage(null)
              }}
              className="cursor-pointer font-semibold text-[var(--color-brand-primary)] hover:underline"
            >
              {mode === 'signin' ? 'Forgot password?' : 'Back to Staff Sign In'}
            </button>
            <Link to="/" className="text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]">
              Customer Storefront ↗
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
