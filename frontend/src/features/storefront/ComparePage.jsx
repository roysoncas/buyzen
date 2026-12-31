import { useEffect, useState } from 'react'
import { ShoppingCart, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, Skeleton } from '../../components/ui/FeedbackStates'
import { formatINR } from '../../lib/formatters'
import { supabase } from '../../lib/supabaseClient'
import { getPrimaryImage, useStore } from './StoreContext'

export function ComparePage() {
  const { compareIds, toggleCompare, clearCompare, addToCart } = useStore()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!supabase || compareIds.length === 0) {
      setProducts([])
      setLoading(false)
      return
    }
    setLoading(true)
    supabase
      .from('products')
      .select(
        '*, brands(name), categories(name), product_images(public_url, is_primary)',
      )
      .in('id', compareIds)
      .eq('status', 'active')
      .is('archived_at', null)
      .then(({ data }) => {
        setProducts(data || [])
        setLoading(false)
      })
  }, [compareIds])

  const allSpecKeys = Array.from(
    new Set(products.flatMap((p) => Object.keys(p.specifications || {}))),
  )

  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Compare Products</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Compare up to 4 electronics side by side ({products.length}/4 selected)
          </p>
        </div>
        {products.length > 0 && (
          <Button variant="secondary" size="sm" onClick={clearCompare}>
            Clear Comparison
          </Button>
        )}
      </div>

      {loading ? (
        <Skeleton className="h-80 w-full" />
      ) : products.length === 0 ? (
        <EmptyState
          title="No products selected for comparison"
          description="Click the Compare icon on any product card in the shop to evaluate prices, stock, warranty, and technical specs side by side."
          action={
            <Link to="/shop">
              <Button variant="primary" size="sm">Browse Electronics</Button>
            </Link>
          }
        />
      ) : (
        <Card spotlight={false} className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-inset)]">
                  <th className="font-mono-tech w-44 p-4 text-[10.5px] font-semibold tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
                    Attribute
                  </th>
                  {products.map((p) => (
                    <th key={p.id} className="p-4 align-top">
                      <div className="flex flex-col items-start gap-2">
                        <div className="flex h-28 w-28 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-studio-bay)] p-2">
                          {getPrimaryImage(p) ? (
                            <img
                              src={getPrimaryImage(p)}
                              alt={p.name}
                              className="max-h-full max-w-full object-contain mix-blend-multiply"
                            />
                          ) : null}
                        </div>
                        <Link
                          to={`/product/${p.slug}`}
                          className="line-clamp-2 text-sm font-bold hover:text-[var(--color-brand-primary)]"
                        >
                          {p.name}
                        </Link>
                        <div className="flex gap-1.5">
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={p.stock_quantity <= 0}
                            onClick={() => addToCart(p)}
                          >
                            <ShoppingCart className="h-3.5 w-3.5" />
                            Add
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleCompare(p.id)}
                            aria-label={`Remove ${p.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[var(--color-danger)]" />
                          </Button>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                <tr>
                  <td className="p-4 font-semibold text-[var(--color-text-secondary)]">Brand</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-4">{p.brands?.name || '—'}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-[var(--color-text-secondary)]">Category</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-4">{p.categories?.name || '—'}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-[var(--color-text-secondary)]">Selling Price</td>
                  {products.map((p) => (
                    <td key={p.id} className="tabular-nums p-4 font-extrabold text-[var(--color-brand-primary)]">
                      {formatINR(p.selling_price)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-[var(--color-text-secondary)]">MRP</td>
                  {products.map((p) => (
                    <td key={p.id} className="tabular-nums p-4 text-[var(--color-text-muted)]">
                      {formatINR(p.mrp)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-[var(--color-text-secondary)]">Availability</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-4">
                      <Badge tone={p.stock_quantity > 0 ? 'success' : 'danger'}>
                        {p.stock_quantity > 0 ? `${p.stock_quantity} in stock` : 'Out of stock'}
                      </Badge>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-[var(--color-text-secondary)]">Warranty</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-4 text-xs">{p.warranty_info || '—'}</td>
                  ))}
                </tr>
                {allSpecKeys.map((key) => (
                  <tr key={key}>
                    <td className="p-4 font-semibold text-[var(--color-text-secondary)]">{key}</td>
                    {products.map((p) => (
                      <td key={p.id} className="p-4 text-xs">
                        {p.specifications?.[key] ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
