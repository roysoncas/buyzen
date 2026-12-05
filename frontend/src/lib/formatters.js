import { supabase } from './supabaseClient'

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
})

export function formatINR(amount) {
  const num = Number(amount ?? 0)
  if (!Number.isFinite(num)) return '₹0.00'
  return inrFormatter.format(num)
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB

export function validateImageFile(file) {
  if (!file) return 'Please select an image file.'
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Only JPEG, PNG, and WebP images are allowed.'
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Image file size must be 5 MB or smaller.'
  }
  return null
}

/**
 * Upload a validated image to a BUYZEN Supabase Storage bucket.
 * Returns { storagePath, publicUrl }.
 */
export async function uploadAdminImage(bucket, folder, file) {
  const validationError = validateImageFile(file)
  if (validationError) throw new Error(validationError)
  if (!supabase) throw new Error('Supabase client is not configured.')

  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '')
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const storagePath = folder ? `${folder}/${safeName}` : safeName

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(storagePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    })

  if (uploadError) throw uploadError

  const { data } = supabase.storage.from(bucket).getPublicUrl(storagePath)
  return { storagePath, publicUrl: data.publicUrl }
}

export async function removeAdminImage(bucket, storagePath) {
  if (!supabase || !storagePath) return
  await supabase.storage.from(bucket).remove([storagePath])
}

/**
 * Safe helper to log admin mutations via public.admin_log_activity RPC.
 * Fails silently on logging error so primary CRUD does not break if audit log is throttled.
 */
export async function logAdminActivity(action, entityType, entityId = null, beforeData = null, afterData = null) {
  if (!supabase) return
  try {
    await supabase.rpc('admin_log_activity', {
      p_action: action,
      p_entity_type: entityType,
      p_entity_id: entityId ? String(entityId) : null,
      p_before: beforeData,
      p_after: afterData,
    })
  } catch {
    // Non-blocking audit call
  }
}
