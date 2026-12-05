import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { formatSupabaseError, isSupabaseConfigured, supabase } from '../../lib/supabaseClient'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [staff, setStaff] = useState(null)
  const [profile, setProfile] = useState(null)
  const [permissions, setPermissions] = useState(new Set())
  const [staffOverrides, setStaffOverrides] = useState([])
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState(null)

  const loadStaffContext = useCallback(async (user) => {
    if (!supabase || !user) {
      setStaff(null)
      setProfile(null)
      setPermissions(new Set())
      setStaffOverrides([])
      return
    }

    const [{ data: staffRow, error: staffErr }, { data: profileRow }] = await Promise.all([
      supabase
        .from('staff_members')
        .select('user_id, role_code, is_active, department, staff_code, hired_at, created_at, staff_roles(display_name)')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('user_profiles')
        .select('id, email, full_name, phone, preferred_language, account_status, avatar_url, avatar_storage_path')
        .eq('id', user.id)
        .maybeSingle(),
    ])

    setProfile(profileRow || null)

    if (staffErr) {
      setAuthError(formatSupabaseError(staffErr, 'Could not verify staff permissions.'))
      setStaff(null)
      setPermissions(new Set())
      setStaffOverrides([])
      return
    }

    const accountActive = !profileRow?.account_status || profileRow.account_status === 'active'
    if (!staffRow || !staffRow.is_active || !accountActive) {
      setStaff(staffRow ? { ...staffRow, is_active: false } : null)
      setPermissions(new Set())
      setStaffOverrides([])
      return
    }

    // Prefer Phase 3 authoritative effective permissions RPC (includes individual grant/deny overrides)
    const { data: effData, error: effErr } = await supabase.rpc('staff_get_effective_permissions')

    if (!effErr && effData && effData.is_active_staff) {
      setStaff({
        ...staffRow,
        staff_code: effData.staff_code || staffRow.staff_code,
        hired_at: effData.hired_at || staffRow.hired_at,
      })
      setPermissions(new Set(Array.isArray(effData.permissions) ? effData.permissions : []))
      setStaffOverrides(Array.isArray(effData.overrides) ? effData.overrides : [])
      setAuthError(null)
      return
    }

    // Graceful fallback before Phase 3 SQL migration is applied
    const { data: rolePerms } = await supabase
      .from('role_permissions')
      .select('permission_code')
      .eq('role_code', staffRow.role_code)

    const permSet = new Set((rolePerms || []).map((p) => p.permission_code))
    setStaff(staffRow)
    setPermissions(permSet)
    setStaffOverrides([])
    setAuthError(null)
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false)
      return
    }

    let mounted = true

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return
      const nextSession = data?.session || null
      setSession(nextSession)
      await loadStaffContext(nextSession?.user || null)
      if (mounted) setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      window.setTimeout(() => {
        if (mounted) {
          void loadStaffContext(nextSession?.user || null)
        }
      }, 0)
    })

    return () => {
      mounted = false
      listener?.subscription?.unsubscribe()
    }
  }, [loadStaffContext])

  const signIn = async (email, password) => {
    if (!supabase) throw new Error('Supabase environment variables are not configured.')
    setAuthError(null)
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) throw new Error(formatSupabaseError(error, 'Invalid email or password.'))
    await loadStaffContext(data.user)
    return data
  }

  const signOut = async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setSession(null)
    setStaff(null)
    setProfile(null)
    setPermissions(new Set())
    setStaffOverrides([])
  }

  const accountActive = !profile?.account_status || profile.account_status === 'active'
  const isActiveStaff = Boolean(staff?.is_active && accountActive)
  const isSuperAdmin = Boolean(isActiveStaff && staff?.role_code === 'super_admin')
  const hasPermission = useCallback(
    (code) => {
      if (!isActiveStaff) return false
      if (staff.role_code === 'super_admin') return true
      return permissions.has(code)
    },
    [isActiveStaff, staff, permissions],
  )

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user || null,
        staff,
        profile,
        permissions,
        staffOverrides,
        isActiveStaff,
        isSuperAdmin,
        hasPermission,
        loading,
        authError,
        signIn,
        signOut,
        refreshStaffContext: () => loadStaffContext(session?.user || null),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
