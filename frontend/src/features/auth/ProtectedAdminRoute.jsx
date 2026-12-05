import { Navigate, useLocation } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Skeleton } from '../../components/ui/FeedbackStates'
import { useAuth } from './AuthContext'

export function ProtectedAdminRoute({ permission = null, children }) {
  const { user, staff, loading, authError, hasPermission, signOut } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-surface)] p-6">
        <div className="w-full max-w-sm space-y-3">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />
  }

  if (!staff || !staff.is_active) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-surface-subtle)] p-4">
        <Card className="max-w-md p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-extrabold text-[var(--color-text-primary)]">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
            Signed in as <strong>{user.email}</strong>, but this account does not have an active
            staff role in <code className="font-mono">public.staff_members</code>.
          </p>
          {authError && (
            <p className="mt-2 text-xs text-[var(--color-danger)]">{authError}</p>
          )}
          <div className="mt-5 flex justify-center">
            <Button variant="secondary" onClick={signOut}>
              Sign Out
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  if (permission && !hasPermission(permission)) {
    return (
      <Card className="p-6 text-center">
        <ShieldAlert
          className="mx-auto mb-2 h-8 w-8 text-[var(--color-warning)]"
          aria-hidden="true"
        />
        <h2 className="text-base font-bold text-[var(--color-text-primary)]">
          Permission Required
        </h2>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Your role (<strong>{staff.staff_roles?.display_name || staff.role_code}</strong>) does
          not include permission <code className="font-mono">{permission}</code>.
        </p>
      </Card>
    )
  }

  return children
}
