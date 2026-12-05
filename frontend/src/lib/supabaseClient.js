import { createClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim()

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseKey &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseKey.includes('your-supabase-publishable'),
)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function getAppUrl() {
  const configured = (import.meta.env.VITE_APP_URL || '').trim()
  if (configured) return configured.replace(/\/+$/, '')
  return typeof window !== 'undefined' ? window.location.origin : ''
}

/**
 * Friendly error extractor for Supabase PostgREST / Auth / Storage errors.
 */
export function formatSupabaseError(error, fallback = 'Operation failed. Please try again.') {
  if (!error) return fallback
  const msg = error.message || error.error_description || fallback
  if (error.code === '23505') return `Duplicate value conflict: ${msg}`
  if (error.code === '23503') return `This record is referenced by other data and cannot be deleted: ${msg}`
  if (error.code === '42501') return 'Permission denied by database security policy (RLS).'
  if (error.code === '23514') return `Validation constraint failed: ${msg}`
  return msg
}
