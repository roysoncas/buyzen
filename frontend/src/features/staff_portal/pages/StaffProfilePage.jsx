import { useEffect, useState } from 'react'
import { Save, Shield, Upload, User } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { PageHeader } from '../../../components/ui/FeedbackStates'
import { Field, Input, Select } from '../../../components/ui/FormFields'
import { useToast } from '../../../hooks/useToast'
import { formatDate } from '../../../lib/formatters'
import { useI18n } from '../../../lib/i18n'
import { formatSupabaseError } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'
import { updateStaffOwnProfile, uploadStaffAvatar } from '../services/staffService'

export function StaffProfilePage() {
  const { user, staff, profile, permissions, staffOverrides, refreshStaffContext } = useAuth()
  const { language, setLanguage } = useI18n()
  const toast = useToast()

  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [prefLang, setPrefLang] = useState(language)
  const [saving, setSaving] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  useEffect(() => {
    setFullName(profile?.full_name || '')
    setPhone(profile?.phone || '')
    setPrefLang(profile?.preferred_language || language || 'en')
  }, [profile, language])

  const handleSave = async (e) => {
    e.preventDefault()
    if (fullName.trim().length < 2) {
      toast.error('Full name must be at least 2 characters.')
      return
    }
    setSaving(true)
    try {
      await updateStaffOwnProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        preferredLanguage: prefLang,
      })
      setLanguage(prefLang)
      await refreshStaffContext()
      toast.success('Profile updated cleanly.')
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not update profile.'))
    } finally {
      setSaving(false)
    }
  }

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !user?.id) return
    setUploadingAvatar(true)
    try {
      const { storagePath, publicUrl } = await uploadStaffAvatar(user.id, file)
      await updateStaffOwnProfile({
        fullName: fullName.trim() || profile?.full_name || user.email,
        phone: phone.trim(),
        preferredLanguage: prefLang,
        avatarUrl: publicUrl,
        avatarStoragePath: storagePath,
      })
      await refreshStaffContext()
      toast.success('Profile photo updated.')
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Avatar upload failed (max 2 MB JPEG/PNG/WebP).'))
    } finally {
      setUploadingAvatar(false)
      e.target.value = ''
    }
  }

  const sortedPerms = Array.from(permissions || []).sort()

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Staff Profile"
        subtitle="Manage permitted personal details. Role assignments, permissions, and account status are managed strictly by Super Admin."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="space-y-5 p-6 lg:col-span-6">
          <div className="flex flex-wrap items-center gap-4 border-b border-[var(--color-border)] pb-5">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name || 'Staff avatar'}
                className="h-18 w-18 rounded-2xl border border-[var(--color-border)] object-cover"
              />
            ) : (
              <div className="flex h-18 w-18 items-center justify-center rounded-2xl bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]">
                <User className="h-8 w-8" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-base font-extrabold">{profile?.full_name || user?.email}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge tone="brand">{staff?.staff_roles?.display_name || staff?.role_code}</Badge>
                <Badge tone={staff?.is_active ? 'success' : 'danger'}>
                  {staff?.is_active ? 'Active' : 'Disabled'}
                </Badge>
                {staff?.staff_code && <Badge tone="neutral">{staff.staff_code}</Badge>}
              </div>
              <label className="mt-2.5 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--color-brand-primary)] hover:underline">
                <Upload className="h-3.5 w-3.5" />
                {uploadingAvatar ? 'Uploading photo…' : 'Upload Profile Photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarUpload}
                  disabled={uploadingAvatar}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <Field label="Work Email (Read-only)" htmlFor="sp-email">
              <Input id="sp-email" value={user?.email || ''} disabled />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full Name" htmlFor="sp-name" required>
                <Input id="sp-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </Field>
              <Field label="Contact Number" htmlFor="sp-phone">
                <Input
                  id="sp-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Preferred Language" htmlFor="sp-lang">
                <Select id="sp-lang" value={prefLang} onChange={(e) => setPrefLang(e.target.value)}>
                  <option value="en">English</option>
                  <option value="hi">हिंदी (Hindi)</option>
                </Select>
              </Field>
              <Field label="Department & Joining Date (Read-only)" htmlFor="sp-dept">
                <Input
                  id="sp-dept"
                  value={`${staff?.department || 'Operations'} · Joined ${formatDate(staff?.hired_at || staff?.created_at)}`}
                  disabled
                />
              </Field>
            </div>
            <Button type="submit" variant="primary" size="md" loading={saving}>
              <Save className="h-4 w-4" />
              Save Permitted Profile Details
            </Button>
          </form>
        </Card>

        <Card className="space-y-4 p-6 lg:col-span-6">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[var(--color-brand-primary)]" />
            <h2 className="text-base font-bold">My Effective Permissions ({sortedPerms.length})</h2>
          </div>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Effective access is calculated by PostgreSQL precedence: Disabled check → Admin lockout →
            Individual Deny → Individual Grant → Assigned Role Default.
          </p>

          {staffOverrides.length > 0 && (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3">
              <p className="mb-2 text-[11px] font-bold tracking-wider uppercase text-[var(--color-text-muted)]">
                Individual Permission Overrides
              </p>
              <div className="flex flex-wrap gap-1.5">
                {staffOverrides.map((ov) => (
                  <Badge key={ov.permission_code} tone={ov.effect === 'grant' ? 'success' : 'danger'}>
                    {ov.effect.toUpperCase()}: {ov.permission_code}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {sortedPerms.map((code) => (
              <span
                key={code}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-2.5 py-1 font-mono text-[11px] text-[var(--color-text-primary)]"
              >
                {code}
              </span>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
