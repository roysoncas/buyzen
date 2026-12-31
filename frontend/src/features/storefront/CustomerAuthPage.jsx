import { useEffect, useState } from 'react'
import { KeyRound, Lock, Mail, UserPlus } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input, PasswordInput } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { formatSupabaseError, getAppUrl, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

export function CustomerAuthPage({ initialMode = 'signin' }) {
  const { user, loading } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const rawRedirect = params.get('redirect')
  const redirect = rawRedirect && rawRedirect !== '/account' ? rawRedirect : '/'

  const [mode, setMode] = useState(initialMode) // 'signin' | 'signup' | 'forgot' | 'reset'
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    setMode(initialMode)
    setError(null)
    setMessage(null)
  }, [initialMode])

  // Allow authenticated users on /reset-password (Supabase recovery session) to set a new password
  if (!loading && user && mode !== 'reset') {
    return <Navigate to={redirect} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!supabase) return
    setSubmitting(true)
    setError(null)
    setMessage(null)

    try {
      const normalizedEmail = email.trim().toLowerCase()
      if (mode === 'signin') {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        })
        if (err) {
          const rawMsg = String(err.message || '').toLowerCase()
          if (rawMsg.includes('invalid login credentials')) {
            throw new Error(
              'Invalid email or password. If this email is new, switch to Create Account. If it was created with Google or you forgot the password, use "Continue with Google" or "Forgot password?".',
            )
          }
          if (rawMsg.includes('email not confirmed')) {
            throw new Error(
              'Email not confirmed yet. Check your inbox (and Spam) for the BUYZEN verification link before signing in.',
            )
          }
          throw err
        }
        toast.success('Signed in to BUYZEN!')
        navigate(redirect, { replace: true })
      } else if (mode === 'signup') {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.')
        }
        if (confirmPassword && password !== confirmPassword) {
          throw new Error('Passwords do not match.')
        }
        const { data: signUpData, error: err } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: `${getAppUrl()}/login`,
            data: { full_name: fullName.trim() },
          },
        })
        if (err) throw err
        // Supabase returns an empty identities array when the email is already registered (password is NOT changed)
        if (signUpData?.user && Array.isArray(signUpData.user.identities) && signUpData.user.identities.length === 0) {
          setError(
            'An account with this email already exists. Switch to Sign In with your existing password, click "Forgot password?" to reset it, or use "Continue with Google".',
          )
          return
        }
        toast.success('BUYZEN account created!')
        if (signUpData?.session) {
          navigate(redirect, { replace: true })
          return
        }
        setMessage(
          'Account created! Please check your email inbox (and Spam) and click the confirmation link before signing in.',
        )
      } else if (mode === 'forgot') {
        const { error: err } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: `${getAppUrl()}/reset-password`,
        })
        if (err) throw err
        setMessage('Password reset instructions have been sent to your email if the account exists.')
      } else if (mode === 'reset') {
        if (password.length < 6) {
          throw new Error('New password must be at least 6 characters.')
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.')
        }
        const { error: err } = await supabase.auth.updateUser({ password })
        if (err) throw err
        toast.success('Password updated successfully!')
        navigate('/', { replace: true })
      }
    } catch (err) {
      setError(formatSupabaseError(err, 'Authentication request failed.'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogleLogin = async () => {
    if (!supabase) return
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${getAppUrl()}${redirect}` },
    })
    if (err) {
      toast.error(formatSupabaseError(err, 'Google login is not enabled yet in Supabase Auth.'))
    }
  }

  const heading =
    mode === 'signin'
      ? 'Sign In to BUYZEN'
      : mode === 'signup'
        ? 'Create Customer Account'
        : mode === 'forgot'
          ? 'Forgot Your Password?'
          : 'Set a New Password'

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-extrabold tracking-tight">{heading}</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          {mode === 'reset'
            ? 'Enter and confirm your new BUYZEN account password below.'
            : 'Manage your cart, wishlist, Indian delivery addresses, and order tracking.'}
        </p>
      </div>

      <Card className="p-6">
        {(mode === 'signin' || mode === 'signup') && (
          <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-[var(--color-surface-subtle)] p-1">
            <Link
              to={`/login${redirect !== '/' ? `?redirect=${encodeURIComponent(redirect)}` : ''}`}
              className={`rounded-lg py-2 text-center text-xs font-bold transition-all ${
                mode === 'signin'
                  ? 'bg-[var(--color-surface-solid)] text-[var(--color-brand-primary)] shadow-xs'
                  : 'text-[var(--color-text-secondary)]'
              }`}
            >
              Sign In
            </Link>
            <Link
              to={`/register${redirect !== '/' ? `?redirect=${encodeURIComponent(redirect)}` : ''}`}
              className={`rounded-lg py-2 text-center text-xs font-bold transition-all ${
                mode === 'signup'
                  ? 'bg-[var(--color-surface-solid)] text-[var(--color-brand-primary)] shadow-xs'
                  : 'text-[var(--color-text-secondary)]'
              }`}
            >
              Create Account
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <Field label="Full Name" htmlFor="cust-name" required>
              <Input
                id="cust-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                required
              />
            </Field>
          )}

          {mode !== 'reset' && (
            <Field label="Email Address" htmlFor="cust-email" required>
              <Input
                id="cust-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </Field>
          )}

          {mode !== 'forgot' && (
            <Field
              label={mode === 'reset' ? 'New Password' : 'Password'}
              htmlFor="cust-pass"
              hint={
                mode === 'signup' || mode === 'reset'
                  ? password.length === 0
                    ? 'Use at least 6 characters (mix letters & numbers for better security).'
                    : password.length < 6
                      ? `${6 - password.length} more character${6 - password.length === 1 ? '' : 's'} required.`
                      : 'Password length looks good.'
                  : undefined
              }
              required
            >
              <PasswordInput
                id="cust-pass"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                aria-invalid={Boolean(
                  (mode === 'signup' || mode === 'reset') && password.length > 0 && password.length < 6,
                )}
                required
              />
            </Field>
          )}

          {(mode === 'signup' || mode === 'reset') && (
            <Field
              label="Confirm Password"
              htmlFor="cust-pass-confirm"
              error={
                confirmPassword.length > 0 && password !== confirmPassword
                  ? 'Passwords do not match.'
                  : undefined
              }
              hint={
                confirmPassword.length > 0 && password === confirmPassword
                  ? 'Passwords match.'
                  : undefined
              }
              required
            >
              <PasswordInput
                id="cust-pass-confirm"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                aria-invalid={Boolean(confirmPassword.length > 0 && password !== confirmPassword)}
                required
              />
            </Field>
          )}

          {error && (
            <div role="alert" className="rounded-xl bg-[var(--color-danger-bg)] p-3 text-xs font-medium text-[var(--color-danger)]">
              {error}
            </div>
          )}
          {message && (
            <div role="status" className="rounded-xl bg-[var(--color-success-bg)] p-3 text-xs font-medium text-[var(--color-success)]">
              {message}
            </div>
          )}

          <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
            {mode === 'signin' ? (
              <>
                <Lock className="h-4 w-4" /> Sign In
              </>
            ) : mode === 'signup' ? (
              <>
                <UserPlus className="h-4 w-4" /> Create Account
              </>
            ) : mode === 'forgot' ? (
              <>
                <Mail className="h-4 w-4" /> Send Reset Link
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" /> Update Password
              </>
            )}
          </Button>
        </form>

        {mode === 'signin' && (
          <div className="mt-3 text-right">
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-[var(--color-brand-primary)] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        )}

        {(mode === 'forgot' || mode === 'reset') && (
          <div className="mt-4 text-center">
            <Link to="/login" className="text-xs font-semibold text-[var(--color-brand-primary)] hover:underline">
              Back to Sign In
            </Link>
          </div>
        )}

        {(mode === 'signin' || mode === 'signup') && (
          <div className="mt-5 border-t border-[var(--color-border)] pt-4">
            <Button variant="secondary" size="md" onClick={handleGoogleLogin} className="w-full">
              Continue with Google
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}
