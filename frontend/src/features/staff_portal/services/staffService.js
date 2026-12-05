import { uploadAdminImage } from '../../../lib/formatters'
import { supabase } from '../../../lib/supabaseClient'

export async function fetchStaffDashboardSummary(days = 30) {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('staff_get_dashboard_and_report', {
    p_days: days,
  })
  if (error) throw error
  return data
}

export async function updateStaffOwnProfile({
  fullName,
  phone,
  preferredLanguage,
  avatarUrl = null,
  avatarStoragePath = null,
}) {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const { data, error } = await supabase.rpc('staff_update_own_profile', {
    p_full_name: fullName,
    p_phone: phone || null,
    p_preferred_language: preferredLanguage || 'en',
    p_avatar_url: avatarUrl || null,
    p_avatar_storage_path: avatarStoragePath || null,
  })
  if (error) throw error
  return data
}

export async function uploadStaffAvatar(userId, file) {
  return uploadAdminImage('staff-avatars', userId, file)
}

export async function updateStaffTaskStatus(taskId, status, workNotes = '') {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const { data, error } = await supabase.rpc('staff_update_task_status', {
    p_task_id: taskId,
    p_status: status,
    p_work_notes: workNotes || null,
  })
  if (error) throw error
  return data
}

export async function updateStaffDeliveryRecord({
  orderId,
  dispatchStatus,
  courierName = '',
  trackingRef = '',
  deliveryNotes = '',
  exceptionReason = '',
}) {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const { data, error } = await supabase.rpc('staff_update_delivery_record', {
    p_order_id: orderId,
    p_dispatch_status: dispatchStatus,
    p_courier_name: courierName || null,
    p_tracking_ref: trackingRef || null,
    p_delivery_notes: deliveryNotes || null,
    p_exception_reason: exceptionReason || null,
  })
  if (error) throw error
  return data
}

export async function submitStaffProductChange(productId, proposedChanges, reason) {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const { data, error } = await supabase.rpc('staff_submit_product_change', {
    p_product_id: productId,
    p_proposed_changes: proposedChanges,
    p_reason: reason,
  })
  if (error) throw error
  return data
}

export async function createCustomerSupportTicket({ subject, description, category, orderId = null }) {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const { data, error } = await supabase.rpc('customer_create_support_ticket', {
    p_subject: subject,
    p_description: description,
    p_category: category || 'order_issue',
    p_order_id: orderId || null,
  })
  if (error) throw error
  return data
}

export async function adminManageStaffOverride({ userId, permissionCode, effect, reason = '' }) {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const { data, error } = await supabase.rpc('admin_manage_staff_override', {
    p_user_id: userId,
    p_permission_code: permissionCode,
    p_effect: effect,
    p_reason: reason || null,
  })
  if (error) throw error
  return data
}

export async function adminAssignStaffTask({
  title,
  description,
  priority,
  module,
  relatedEntityId,
  assignedTo,
  dueAt,
}) {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const { data, error } = await supabase.rpc('admin_assign_staff_task', {
    p_title: title,
    p_description: description || null,
    p_priority: priority || 'medium',
    p_module: module || 'general',
    p_related_entity_id: relatedEntityId || null,
    p_assigned_to: assignedTo,
    p_due_at: dueAt ? new Date(dueAt).toISOString() : null,
  })
  if (error) throw error
  return data
}

export async function adminReviewProductChange(requestId, decision, reviewNotes = '') {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const { data, error } = await supabase.rpc('admin_review_product_change', {
    p_request_id: requestId,
    p_decision: decision,
    p_review_notes: reviewNotes || null,
  })
  if (error) throw error
  return data
}

export async function adminFetchStaffPerformance(days = 30) {
  if (!supabase) return []
  const { data, error } = await supabase.rpc('admin_get_staff_performance', {
    p_days: days,
  })
  if (error) throw error
  return Array.isArray(data) ? data : []
}
