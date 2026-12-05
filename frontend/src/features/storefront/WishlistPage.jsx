import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { EmptyState, Skeleton } from '../../components/ui/FeedbackStates'
import { supabase } from '../../lib/supabaseClient'
import { ProductCard } from './ProductCard'
import { useStore } from './StoreContext'

export function WishlistPage() {
  const { wishlistIds } = useStore()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!supabase || wishlistIds.length === 0) {
      setProducts([])
      setLoading(false)
      return
    }
    setLoading(true)
    supabase
      .from('products')
      .select(
        'id, sku, name, slug, mrp, selling_price, stock_quantity, low_stock_threshold, brands(name), product_images(public_url, is_primary)',
      )
      .in('id', wishlistIds)
      .eq('status', 'active')
      .is('archived_at', null)
      .then(({ data }) => {
        setProducts(data || [])
        setLoading(false)
      })
  }, [wishlistIds])

  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Saved Wishlist</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          {products.length} saved electronics
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-80 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          title="Your wishlist is empty"
          description="Tap the heart icon on any product card to save electronics you want to watch or buy later."
          action={
            <Link to="/shop">
              <Button variant="primary" size="sm">Explore Shop</Button>
            </Link>
          }
        />
      ) : (
        <div className="buyzen-stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  )
}
