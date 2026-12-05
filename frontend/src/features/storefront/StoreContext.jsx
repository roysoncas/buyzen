import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useToast } from '../../hooks/useToast'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'

const StoreContext = createContext(null)

const LS_CART = 'buyzen_guest_cart_v1'
const LS_WISHLIST = 'buyzen_guest_wishlist_v1'
const LS_COMPARE = 'buyzen_compare_v1'
const LS_RECENT = 'buyzen_recent_v1'
const LS_SEARCHES = 'buyzen_recent_searches_v1'

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage errors
  }
}

export function getPrimaryImage(product) {
  if (!product?.product_images?.length) return null
  const primary = product.product_images.find((img) => img.is_primary)
  return primary?.public_url || product.product_images[0]?.public_url || null
}

export function StoreProvider({ children }) {
  const { user } = useAuth()
  const toast = useToast()

  const [cartItems, setCartItems] = useState([])
  const [wishlistIds, setWishlistIds] = useState([])
  const [compareIds, setCompareIds] = useState(() => readJson(LS_COMPARE, []))
  const [recentIds, setRecentIds] = useState(() => readJson(LS_RECENT, []))
  const [recentSearches, setRecentSearches] = useState(() => readJson(LS_SEARCHES, []))
  const [cartOpen, setCartOpen] = useState(false)
  const [syncingCart, setSyncingCart] = useState(false)

  const refreshCartAndWishlist = useCallback(async () => {
    if (!supabase || !user) {
      setCartItems(readJson(LS_CART, []))
      setWishlistIds(readJson(LS_WISHLIST, []))
      setRecentIds(readJson(LS_RECENT, []))
      return
    }

    setSyncingCart(true)
    try {
      // Safely merge guest cart via server RPC (validates stock & avoids expression-index upsert bugs)
      const guestCart = readJson(LS_CART, [])
      if (guestCart.length > 0) {
        const payload = guestCart.map((item) => ({
          product_id: item.product_id,
          variant_id: item.variant_id || null,
          quantity: Math.min(50, Math.max(1, Number(item.quantity) || 1)),
        }))
        const { error: mergeErr } = await supabase.rpc('customer_merge_cart', { p_items: payload })
        if (!mergeErr) {
          writeJson(LS_CART, [])
        }
      }

      const [cartRes, wishRes, recRes] = await Promise.all([
        supabase
          .from('cart_items')
          .select(
            'id, product_id, variant_id, quantity, products(id, name, slug, sku, mrp, selling_price, stock_quantity, status, archived_at, brands(name), product_images(public_url, is_primary)), product_variants(id, variant_name, sku, selling_price_override, mrp_override, stock_quantity, is_active, archived_at)',
          )
          .eq('user_id', user.id)
          .order('created_at', { ascending: true }),
        supabase.from('wishlist_items').select('product_id').eq('user_id', user.id),
        supabase
          .from('recently_viewed_products')
          .select('product_id')
          .eq('user_id', user.id)
          .order('viewed_at', { ascending: false })
          .limit(8),
      ])

      if (!cartRes.error && cartRes.data) {
        setCartItems(cartRes.data)
      }
      if (!wishRes.error && wishRes.data) {
        setWishlistIds(wishRes.data.map((w) => w.product_id))
      }
      if (!recRes.error && recRes.data) {
        setRecentIds(recRes.data.map((r) => r.product_id))
      }
    } catch {
      setCartItems(readJson(LS_CART, []))
      setWishlistIds(readJson(LS_WISHLIST, []))
    } finally {
      setSyncingCart(false)
    }
  }, [user])

  useEffect(() => {
    void refreshCartAndWishlist()
  }, [refreshCartAndWishlist])

  const addToCart = useCallback(
    async (product, { variant = null, quantity = 1, openDrawer = true } = {}) => {
      const avail = variant ? variant.stock_quantity : product.stock_quantity
      if (avail <= 0) {
        toast.error('This product is currently out of stock.')
        return
      }

      if (supabase && user) {
        try {
          const existing = cartItems.find(
            (c) => c.product_id === product.id && (c.variant_id || null) === (variant?.id || null),
          )
          const nextQty = Math.min(avail, (existing?.quantity || 0) + quantity)
          if (existing?.id && !String(existing.id).startsWith('local-')) {
            const { error } = await supabase
              .from('cart_items')
              .update({ quantity: nextQty })
              .eq('id', existing.id)
            if (error) throw error
          } else {
            const { error } = await supabase.from('cart_items').insert({
              user_id: user.id,
              product_id: product.id,
              variant_id: variant?.id || null,
              quantity: nextQty,
            })
            if (error) throw error
          }
          await refreshCartAndWishlist()
          if (openDrawer) setCartOpen(true)
          return
        } catch (err) {
          const msg = formatSupabaseError(err, '')
          if (!msg.includes('cart_items') && !msg.includes('schema cache')) {
            toast.error(msg)
            return
          }
        }
      }

      setCartItems((prev) => {
        const idx = prev.findIndex(
          (c) => c.product_id === product.id && (c.variant_id || null) === (variant?.id || null),
        )
        const next = [...prev]
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            quantity: Math.min(avail, next[idx].quantity + quantity),
          }
        } else {
          next.push({
            id: `local-${product.id}-${variant?.id || 'base'}`,
            product_id: product.id,
            variant_id: variant?.id || null,
            quantity: Math.min(avail, quantity),
            products: product,
            product_variants: variant,
          })
        }
        writeJson(LS_CART, next)
        return next
      })
      if (openDrawer) setCartOpen(true)
    },
    [user, cartItems, refreshCartAndWishlist, toast],
  )

  const updateCartQuantity = useCallback(
    async (cartItem, nextQuantity) => {
      if (nextQuantity <= 0) {
        if (supabase && user && !String(cartItem.id).startsWith('local-')) {
          await supabase.from('cart_items').delete().eq('id', cartItem.id)
          await refreshCartAndWishlist()
          return
        }
        setCartItems((prev) => {
          const next = prev.filter((c) => c.id !== cartItem.id)
          writeJson(LS_CART, next)
          return next
        })
        return
      }

      const maxStock =
        cartItem.product_variants?.stock_quantity ?? cartItem.products?.stock_quantity ?? 50
      if (nextQuantity > maxStock) {
        toast.error(`Only ${maxStock} unit(s) available in stock.`)
        return
      }
      const clamped = Math.min(50, Math.max(1, nextQuantity))

      if (supabase && user && !String(cartItem.id).startsWith('local-')) {
        const { error } = await supabase
          .from('cart_items')
          .update({ quantity: clamped })
          .eq('id', cartItem.id)
        if (error) {
          toast.error(formatSupabaseError(error, 'Could not update quantity.'))
        } else {
          await refreshCartAndWishlist()
        }
        return
      }

      setCartItems((prev) => {
        const next = prev.map((c) => (c.id === cartItem.id ? { ...c, quantity: clamped } : c))
        writeJson(LS_CART, next)
        return next
      })
    },
    [user, refreshCartAndWishlist, toast],
  )

  const removeFromCart = useCallback(
    async (cartItem) => {
      await updateCartQuantity(cartItem, 0)
      toast.info('Removed item from cart.')
    },
    [updateCartQuantity, toast],
  )

  const clearCart = useCallback(async () => {
    if (supabase && user) {
      await supabase.from('cart_items').delete().eq('user_id', user.id)
    }
    writeJson(LS_CART, [])
    setCartItems([])
  }, [user])

  const toggleWishlist = useCallback(
    async (productId) => {
      const exists = wishlistIds.includes(productId)
      if (supabase && user) {
        try {
          if (exists) {
            await supabase
              .from('wishlist_items')
              .delete()
              .eq('user_id', user.id)
              .eq('product_id', productId)
            setWishlistIds((prev) => prev.filter((id) => id !== productId))
            toast.info('Removed from wishlist.')
          } else {
            const { error } = await supabase
              .from('wishlist_items')
              .insert({ user_id: user.id, product_id: productId })
            if (error) throw error
            setWishlistIds((prev) => [...prev, productId])
            toast.success('Saved to wishlist.')
          }
          return
        } catch {
          // Fallback cleanly if migration pending
        }
      }

      setWishlistIds((prev) => {
        const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId]
        writeJson(LS_WISHLIST, next)
        return next
      })
      toast[exists ? 'info' : 'success'](exists ? 'Removed from wishlist.' : 'Saved to wishlist.')
    },
    [user, wishlistIds, toast],
  )

  const toggleCompare = useCallback(
    (productId) => {
      setCompareIds((prev) => {
        if (prev.includes(productId)) {
          const next = prev.filter((id) => id !== productId)
          writeJson(LS_COMPARE, next)
          toast.info('Removed from comparison.')
          return next
        }
        if (prev.length >= 4) {
          toast.error('You can compare up to 4 products at a time.')
          return prev
        }
        const next = [...prev, productId]
        writeJson(LS_COMPARE, next)
        toast.success('Added to product comparison.')
        return next
      })
    },
    [toast],
  )

  const recordRecentlyViewed = useCallback(
    (productId) => {
      if (!productId) return
      setRecentIds((prev) => {
        const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8)
        if (!user) writeJson(LS_RECENT, next)
        return next
      })

      if (supabase && user) {
        supabase
          .from('recently_viewed_products')
          .upsert(
            { user_id: user.id, product_id: productId, viewed_at: new Date().toISOString() },
            { onConflict: 'user_id,product_id' },
          )
          .then(() => {})
          .catch(() => {})
      }
    },
    [user],
  )

  const recordSearchTerm = useCallback((term) => {
    const clean = String(term || '').trim()
    if (clean.length < 2) return
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 6)
      writeJson(LS_SEARCHES, next)
      return next
    })
  }, [])

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
    [cartItems],
  )

  const cartSubtotal = useMemo(
    () =>
      cartItems.reduce((sum, item) => {
        const price =
          item.product_variants?.selling_price_override ?? item.products?.selling_price ?? 0
        return sum + Number(price) * (Number(item.quantity) || 0)
      }, 0),
    [cartItems],
  )

  return (
    <StoreContext.Provider
      value={{
        cartItems,
        cartCount,
        cartSubtotal,
        cartOpen,
        setCartOpen,
        syncingCart,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        refreshCartAndWishlist,
        wishlistIds,
        toggleWishlist,
        compareIds,
        toggleCompare,
        clearCompare: () => {
          writeJson(LS_COMPARE, [])
          setCompareIds([])
        },
        recentIds,
        recordRecentlyViewed,
        recentSearches,
        recordSearchTerm,
        clearRecentSearches: () => {
          writeJson(LS_SEARCHES, [])
          setRecentSearches([])
        },
      }}
    >
      {children}
    </StoreContext.Provider>
  )
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}
