import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  ChevronRight,
  Cpu,
  Gamepad2,
  Headphones,
  Keyboard,
  Laptop,
  Smartphone,
  Watch,
  Wifi,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/FeedbackStates'
import { useI18n } from '../../lib/i18n'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'

const CAT_ICONS = {
  mobiles: Smartphone,
  computers: Laptop,
  'computer-accessories': Keyboard,
  gaming: Gamepad2,
  audio: Headphones,
  'smart-devices': Watch,
  networking: Wifi,
}

export function CategoriesDirectoryPage() {
  const { language } = useI18n()
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('categories')
        .select('id, name, name_hi, slug, description, parent_id, image_url, display_order')
        .eq('is_active', true)
        .order('display_order', { ascending: true })
      if (err) throw err
      setCategories(data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Could not load categories.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const parents = categories.filter((c) => !c.parent_id)
  const childrenByParent = categories.reduce((map, c) => {
    if (c.parent_id) {
      if (!map[c.parent_id]) map[c.parent_id] = []
      map[c.parent_id].push(c)
    }
    return map
  }, {})

  return (
    <div className="mx-auto max-w-[var(--container-max)] space-y-8 px-4 pt-6 sm:px-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
        <Link to="/" className="hover:text-[var(--color-brand-primary)]">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-[var(--color-text-primary)]">Categories</span>
      </nav>

      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          {language === 'hi' ? 'सभी श्रेणियाँ' : 'Browse Categories'}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Explore BUYZEN&apos;s {parents.length} primary electronics departments and their subcategories.
        </p>
      </div>

      {error && <ErrorState title="Could not load categories" description={error} onRetry={load} />}

      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
      ) : parents.length === 0 ? (
        <EmptyState title="No active categories" description="Categories will appear once active in Admin Panel." />
      ) : (
        <div className="buyzen-stagger grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {parents.map((parent) => {
            const Icon = CAT_ICONS[parent.slug] || Cpu
            const subs = childrenByParent[parent.id] || []
            return (
              <Card key={parent.id} hover className="flex flex-col p-5">
                <div className="flex items-start gap-3.5">
                  {parent.image_url ? (
                    <img
                      src={parent.image_url}
                      alt={parent.name}
                      className="h-14 w-14 shrink-0 rounded-2xl object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/category/${encodeURIComponent(parent.slug)}`}
                      className="text-lg font-extrabold text-[var(--color-text-primary)] hover:text-[var(--color-brand-primary)]"
                    >
                      {language === 'hi' && parent.name_hi ? parent.name_hi : parent.name}
                    </Link>
                    {parent.description && (
                      <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                        {parent.description}
                      </p>
                    )}
                  </div>
                </div>

                {subs.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {subs.map((sub) => (
                      <Link
                        key={sub.id}
                        to={`/category/${encodeURIComponent(sub.slug)}`}
                        className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-1 text-xs font-semibold text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-brand-primary)] hover:text-[var(--color-brand-primary)]"
                      >
                        {language === 'hi' && sub.name_hi ? sub.name_hi : sub.name}
                      </Link>
                    ))}
                  </div>
                )}

                <div className="mt-auto pt-4">
                  <Link
                    to={`/category/${encodeURIComponent(parent.slug)}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-brand-primary)] hover:underline"
                  >
                    Shop {parent.name}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
