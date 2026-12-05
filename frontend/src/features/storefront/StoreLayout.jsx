import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Clock,
  GitCompareArrows,
  Globe,
  Heart,
  Menu,
  Minus,
  Moon,
  Plus,
  Search,
  Shield,
  ShoppingCart,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { formatINR } from '../../lib/formatters'
import { useI18n } from '../../lib/i18n'
import { supabase } from '../../lib/supabaseClient'
import { useTheme } from '../../lib/theme'
import { useAuth } from '../auth/AuthContext'
import { fetchSearchSuggestions } from './services/catalogService'
import { getPrimaryImage, useStore } from './StoreContext'

export function StoreLayout() {
  const { user, staff } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { language, setLanguage } = useI18n()
  const {
    cartItems,
    cartCount,
    cartSubtotal,
    cartOpen,
    setCartOpen,
    updateCartQuantity,
    removeFromCart,
    wishlistIds,
    compareIds,
    recentSearches,
    recordSearchTerm,
    clearRecentSearches,
  } = useStore()

  const navigate = useNavigate()
  const location = useLocation()
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [suggestions, setSuggestions] = useState([])
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [storeMeta, setStoreMeta] = useState({ business: null, shipping: null })
  const searchWrapRef = useRef(null)

  // Fetch public business_settings & shipping_settings for dynamic announcement bar and footer
  useEffect(() => {
    let active = true
    if (!supabase) return
    Promise.all([
      supabase
        .from('business_settings')
        .select('store_name, tagline, support_email, support_phone, business_address, state_code')
        .eq('id', true)
        .maybeSingle(),
      supabase
        .from('shipping_settings')
        .select('shipping_mode, flat_rate_inr, free_shipping_threshold_inr, is_active')
        .eq('id', true)
        .maybeSingle(),
    ])
      .then(([bizRes, shipRes]) => {
        if (!active) return
        setStoreMeta({
          business: bizRes.error ? null : bizRes.data,
          shipping: shipRes.error ? null : shipRes.data,
        })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Debounced live search suggestions (250ms)
  useEffect(() => {
    const clean = searchQuery.trim()
    if (clean.length < 2) {
      setSuggestions([])
      setLoadingSuggestions(false)
      setActiveIndex(-1)
      return
    }
    let cancelled = false
    setLoadingSuggestions(true)
    const timer = window.setTimeout(async () => {
      const results = await fetchSearchSuggestions(clean)
      if (!cancelled) {
        setSuggestions(results)
        setLoadingSuggestions(false)
        setActiveIndex(-1)
      }
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [searchQuery])

  // Close search dropdown on outside click
  useEffect(() => {
    const onDocClick = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setSearchFocused(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setCartOpen(false)
        setMobileMenuOpen(false)
        setSearchFocused(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setCartOpen])

  const submitSearch = (rawTerm) => {
    const q = String(rawTerm ?? searchQuery).trim()
    if (q) {
      recordSearchTerm(q)
      navigate(`/search?q=${encodeURIComponent(q)}`)
    } else {
      navigate('/shop')
    }
    setSearchFocused(false)
    setMobileMenuOpen(false)
  }

  const handleSearch = (e) => {
    e.preventDefault()
    if (activeIndex >= 0 && suggestions[activeIndex]) {
      const chosen = suggestions[activeIndex]
      recordSearchTerm(chosen.name)
      setSearchFocused(false)
      setSearchQuery('')
      navigate(`/product/${chosen.slug}`)
      return
    }
    submitSearch(searchQuery)
  }

  const handleSearchKeyDown = (e) => {
    if (!searchFocused || suggestions.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1))
    }
  }

  const navLinks = [
    { to: '/', label: language === 'hi' ? 'होम' : 'Home', end: true },
    { to: '/shop', label: language === 'hi' ? 'शॉप' : 'Shop' },
    { to: '/categories', label: language === 'hi' ? 'श्रेणियाँ' : 'Categories' },
    { to: '/deals', label: language === 'hi' ? 'ऑफ़र' : 'Deals' },
    { to: '/support', label: language === 'hi' ? 'सहायता' : 'Support' },
  ]

  // Build truthful announcement bar text from configured database settings
  const shippingInfo = storeMeta.shipping
  const announcementText = (() => {
    if (
      shippingInfo?.is_active &&
      shippingInfo.shipping_mode === 'threshold_free' &&
      shippingInfo.free_shipping_threshold_inr
    ) {
      return language === 'hi'
        ? `₹${Number(shippingInfo.free_shipping_threshold_inr).toLocaleString('en-IN')} से अधिक के ऑर्डर पर मुफ़्त डिलीवरी · BUYZEN इलेक्ट्रॉनिक्स`
        : `Free India shipping on orders above ${formatINR(shippingInfo.free_shipping_threshold_inr)} · Verified BUYZEN stock`
    }
    if (shippingInfo?.is_active && shippingInfo.shipping_mode === 'flat_rate') {
      return language === 'hi'
        ? `फ्लैट डिलीवरी शुल्क ${formatINR(shippingInfo.flat_rate_inr || 0)} · पूरे भारत में इलेक्ट्रॉनिक्स`
        : `Flat India shipping ${formatINR(shippingInfo.flat_rate_inr || 0)} · Multi-brand electronics in INR (₹)`
    }
    return language === 'hi'
      ? `${storeMeta.business?.store_name || 'BUYZEN'} — मल्टी-ब्रांड इलेक्ट्रॉनिक्स स्टोर · पारदर्शी भारतीय कीमतें (₹)`
      : `${storeMeta.business?.store_name || 'BUYZEN'} · ${storeMeta.business?.tagline || 'Multi-brand electronics marketplace across India'}`
  })()

  const showDropdown =
    searchFocused &&
    (searchQuery.trim().length >= 2 || (searchQuery.trim().length === 0 && recentSearches.length > 0))

  return (
    <div className="buyzen-aurora-shell flex min-h-screen flex-col text-[var(--color-text-primary)]">
      <div aria-hidden="true" className="buyzen-aurora-orb buyzen-aurora-orb-1" />
      <div aria-hidden="true" className="buyzen-aurora-orb buyzen-aurora-orb-2" />

      {/* Top Dark Navy Announcement Strip */}
      <div className="bg-[#071326] text-[11.5px] text-slate-200">
        <div className="mx-auto flex min-h-9 max-w-[var(--container-max)] flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-medium text-white">{announcementText}</span>
            <span className="hidden text-slate-500 md:inline" aria-hidden="true">|</span>
            <span className="hidden text-sky-300 md:inline">INR (₹)</span>
          </div>

          <div className="flex items-center gap-3">
            {staff?.is_active && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300 transition-colors hover:bg-white/20"
              >
                <Shield className="h-3 w-3" aria-hidden="true" />
                Admin Panel
              </Link>
            )}

            <label className="inline-flex items-center gap-1">
              <Globe className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span className="sr-only">Language</span>
              <select
                aria-label="Website language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="cursor-pointer bg-transparent text-xs font-semibold text-white focus:outline-none"
              >
                <option value="en" className="bg-[#071326]">English</option>
                <option value="hi" className="bg-[#071326]">हिंदी</option>
              </select>
            </label>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-slate-200 hover:bg-white/10"
            >
              {theme === 'light' ? (
                <Moon className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Sticky Frosted Glass Primary Storefront Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-surface)] backdrop-blur-xl">
        <div className="mx-auto flex min-h-[72px] max-w-[var(--container-max)] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--color-border)] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <Link
              to="/"
              className="inline-flex items-center rounded-xl bg-white px-2.5 py-1 shadow-xs transition-transform hover:scale-[1.02]"
            >
              <img
                src="/brand/buyzen-logo.png"
                alt="BUYZEN — Shop Smarter. Live Better."
                className="h-8 w-auto object-contain sm:h-9"
              />
            </Link>
          </div>

          <nav aria-label="Store navigation" className="hidden items-center gap-1 lg:flex">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  [
                    'inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-all duration-150',
                    isActive
                      ? 'bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]',
                  ].join(' ')
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          {/* Debounced Live Search Bar with Suggestions & Recent Searches */}
          <div ref={searchWrapRef} className="relative hidden max-w-md flex-1 md:block">
            <form onSubmit={handleSearch} role="search" className="relative flex w-full items-center">
              <Search
                className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={
                  language === 'hi'
                    ? 'मोबाइल, लैपटॉप, गेमिंग, ऑडियो खोजें…'
                    : 'Search smartphones, laptops, audio, gaming…'
                }
                aria-label="Search products"
                aria-expanded={showDropdown}
                aria-autocomplete="list"
                className="h-10 w-full rounded-full border border-[var(--color-border)] bg-[var(--color-surface-solid)]/90 pr-9 pl-10 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-all focus:border-[var(--color-brand-primary)] focus:ring-4 focus:ring-[var(--color-brand-soft)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery('')
                    setSuggestions([])
                  }}
                  className="absolute right-2.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </form>

            {showDropdown && (
              <div
                role="listbox"
                className="absolute top-12 right-0 left-0 z-50 overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-solid)] shadow-xl"
              >
                {searchQuery.trim().length >= 2 ? (
                  loadingSuggestions ? (
                    <p className="px-4 py-3 text-xs text-[var(--color-text-muted)]">Searching catalogue…</p>
                  ) : suggestions.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-[var(--color-text-secondary)]">
                      No instant matches. Press <kbd className="rounded border px-1 font-mono">Enter</kbd> to search all fields.
                    </div>
                  ) : (
                    <ul>
                      {suggestions.map((item, idx) => {
                        const thumb = getPrimaryImage(item)
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => {
                                recordSearchTerm(item.name)
                                setSearchFocused(false)
                                setSearchQuery('')
                                navigate(`/product/${item.slug}`)
                              }}
                              className={`flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
                                idx === activeIndex
                                  ? 'bg-[var(--color-brand-soft)]'
                                  : 'hover:bg-[var(--color-surface-subtle)]'
                              }`}
                            >
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white p-1">
                                {thumb ? (
                                  <img src={thumb} alt="" className="max-h-full max-w-full object-contain" />
                                ) : (
                                  <Search className="h-3.5 w-3.5 text-slate-400" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                                  {item.name}
                                </p>
                                <p className="text-[11px] text-[var(--color-text-muted)]">
                                  {item.brands?.name || 'BUYZEN'}
                                </p>
                              </div>
                              <span className="tabular-nums text-xs font-extrabold text-[var(--color-brand-primary)]">
                                {formatINR(item.selling_price)}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                      <li className="border-t border-[var(--color-border)]">
                        <button
                          type="button"
                          onClick={() => submitSearch(searchQuery)}
                          className="flex w-full cursor-pointer items-center justify-between px-4 py-2.5 text-xs font-bold text-[var(--color-brand-primary)] hover:bg-[var(--color-brand-soft)]/50"
                        >
                          <span>View all results for &ldquo;{searchQuery.trim()}&rdquo;</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    </ul>
                  )
                ) : (
                  <div className="p-3">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="text-[11px] font-bold tracking-wider text-[var(--color-text-muted)] uppercase">
                        Recent Searches
                      </span>
                      <button
                        type="button"
                        onClick={clearRecentSearches}
                        className="cursor-pointer text-[11px] font-semibold text-[var(--color-brand-primary)] hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {recentSearches.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => {
                            setSearchQuery(term)
                            submitSearch(term)
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-1 text-xs font-medium hover:border-[var(--color-brand-primary)]"
                        >
                          <Clock className="h-3 w-3 text-[var(--color-text-muted)]" />
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Action Icons */}
          <div className="flex items-center gap-1">
            <Link
              to="/compare"
              aria-label={`Compare products, ${compareIds.length} selected`}
              className="relative hidden h-10 w-10 items-center justify-center rounded-xl text-[var(--color-text-secondary)] transition-all hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-brand-primary)] sm:inline-flex"
            >
              <GitCompareArrows className="h-5 w-5" aria-hidden="true" />
              {compareIds.length > 0 && (
                <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-brand-primary)] px-1 text-[10px] font-bold text-white">
                  {compareIds.length}
                </span>
              )}
            </Link>

            <Link
              to="/wishlist"
              aria-label={`Wishlist, ${wishlistIds.length} items`}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--color-text-secondary)] transition-all hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-brand-primary)]"
            >
              <Heart className="h-5 w-5" aria-hidden="true" />
              {wishlistIds.length > 0 && (
                <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <Link
              to={user ? '/account' : '/login'}
              aria-label={user ? 'My account' : 'Sign in'}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-[var(--color-text-secondary)] transition-all hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-brand-primary)]"
            >
              <User className="h-5 w-5" aria-hidden="true" />
              <span className="hidden xl:inline">{user ? 'Account' : 'Sign In'}</span>
            </Link>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Open shopping cart, ${cartCount} items`}
              className="relative inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563eb] to-[#0ea5e9] px-3.5 text-xs font-bold text-white shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-95"
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Cart</span>
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 text-[11px] font-extrabold">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <div key={location.pathname + location.search} className="buyzen-page-enter">
          <Outlet />
        </div>
      </main>

      {/* Dark Navy Storefront Footer */}
      <footer className="mt-20 bg-[#071326] text-slate-300">
        <div className="mx-auto max-w-[var(--container-max)] px-4 py-14 sm:px-6">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Link to="/" className="inline-flex rounded-xl bg-white px-3 py-1.5">
                <img src="/brand/buyzen-logo.png" alt="BUYZEN" className="h-8 w-auto" />
              </Link>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-400">
                {storeMeta.business?.store_name || 'BUYZEN'} is a multi-brand electronics
                destination for customers across India — offering genuine devices and transparent INR (₹) pricing.
              </p>
              <div className="mt-4 space-y-1 text-xs text-slate-400">
                <p>
                  Email:{' '}
                  <span className="text-slate-200">
                    {storeMeta.business?.support_email || 'To be configured in Admin Settings'}
                  </span>
                </p>
                <p>
                  Phone:{' '}
                  <span className="text-slate-200">
                    {storeMeta.business?.support_phone || 'To be configured in Admin Settings'}
                  </span>
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold tracking-wider text-white uppercase">Categories</h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/category/mobiles" className="hover:text-white">Mobiles &amp; Tablets</Link></li>
                <li><Link to="/category/computers" className="hover:text-white">Computers &amp; Monitors</Link></li>
                <li><Link to="/category/gaming" className="hover:text-white">Gaming Hardware</Link></li>
                <li><Link to="/category/audio" className="hover:text-white">Headphones &amp; Speakers</Link></li>
                <li><Link to="/category/smart-devices" className="hover:text-white">Smartwatches &amp; Bands</Link></li>
                <li><Link to="/category/networking" className="hover:text-white">Networking</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold tracking-wider text-white uppercase">Customer</h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/shop" className="hover:text-white">Browse All Products</Link></li>
                <li><Link to="/deals" className="hover:text-white">Deals &amp; Coupons</Link></li>
                <li><Link to="/cart" className="hover:text-white">Shopping Cart</Link></li>
                <li><Link to="/wishlist" className="hover:text-white">Wishlist</Link></li>
                <li><Link to="/compare" className="hover:text-white">Compare Products</Link></li>
                <li><Link to="/account" className="hover:text-white">Orders &amp; Profile</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold tracking-wider text-white uppercase">Support &amp; Policies</h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/support" className="hover:text-white">Customer Support</Link></li>
                <li><Link to="/policies/shipping" className="hover:text-white">Shipping Information</Link></li>
                <li><Link to="/policies/returns" className="hover:text-white">Return &amp; Refund Policy</Link></li>
                <li><Link to="/policies/privacy" className="hover:text-white">Privacy Policy</Link></li>
                <li><Link to="/policies/terms" className="hover:text-white">Terms &amp; Conditions</Link></li>
                <li><Link to="/admin/login" className="text-sky-300 hover:text-white">Admin Sign In</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} {storeMeta.business?.store_name || 'BUYZEN'} Electronics. All rights reserved.</p>
            <p>India · INR (₹) · English &amp; हिंदी</p>
          </div>
        </div>
      </footer>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Store menu">
          <div
            className="buyzen-backdrop-enter fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="buyzen-drawer-enter fixed inset-y-3 left-3 flex w-72 max-w-[85vw] flex-col rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface-solid)] p-5 shadow-[var(--shadow-drawer)]">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-4">
              <div className="rounded-xl bg-white px-2.5 py-1">
                <img src="/brand/buyzen-logo.png" alt="BUYZEN" className="h-7 w-auto" />
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--color-surface-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSearch} className="mt-4">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products…"
                className="h-10 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3.5 text-sm"
              />
            </form>
            <nav className="mt-4 flex flex-col gap-1 overflow-y-auto">
              {navLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-brand-soft)]"
                >
                  {link.label}
                </NavLink>
              ))}
              <Link
                to="/cart"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-brand-soft)]"
              >
                Shopping Cart ({cartCount})
              </Link>
              <Link
                to="/compare"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-brand-soft)]"
              >
                Compare ({compareIds.length})
              </Link>
              <Link
                to="/wishlist"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-brand-soft)]"
              >
                Wishlist ({wishlistIds.length})
              </Link>
              <Link
                to={user ? '/account' : '/login'}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-brand-soft)]"
              >
                {user ? 'My Account' : 'Sign In / Register'}
              </Link>
            </nav>
          </div>
        </div>
      )}

      {/* Slide-Over Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping cart">
          <div
            className="buyzen-backdrop-enter fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
            onClick={() => setCartOpen(false)}
          />
          <div className="buyzen-modal-enter relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--color-border)] bg-[var(--color-surface-solid)] shadow-[var(--shadow-drawer)]">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-[var(--color-brand-primary)]" />
                <h2 className="text-base font-bold">Shopping Cart ({cartCount})</h2>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close cart"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--color-surface-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {cartItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <ShoppingCart className="mb-3 h-10 w-10 text-[var(--color-text-muted)]" />
                  <p className="text-sm font-bold">Your cart is empty</p>
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    Explore genuine multi-brand electronics to add items here.
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    className="mt-4"
                    onClick={() => {
                      setCartOpen(false)
                      navigate('/shop')
                    }}
                  >
                    Browse Shop
                  </Button>
                </div>
              ) : (
                <ul className="space-y-3">
                  {cartItems.map((item) => {
                    const product = item.products || {}
                    const price =
                      item.product_variants?.selling_price_override ?? product.selling_price ?? 0
                    const thumb = getPrimaryImage(product)
                    return (
                      <li
                        key={item.id}
                        className="flex gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/60 p-3"
                      >
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white p-1.5">
                          {thumb ? (
                            <img src={thumb} alt={product.name} className="max-h-full max-w-full object-contain" />
                          ) : (
                            <span className="text-[10px] text-slate-400">IMG</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/product/${product.slug}`}
                            onClick={() => setCartOpen(false)}
                            className="line-clamp-1 text-sm font-bold hover:text-[var(--color-brand-primary)]"
                          >
                            {product.name}
                          </Link>
                          {item.product_variants?.variant_name && (
                            <p className="text-[11px] text-[var(--color-text-muted)]">
                              {item.product_variants.variant_name}
                            </p>
                          )}
                          <p className="tabular-nums mt-1 text-sm font-extrabold">
                            {formatINR(price)}
                          </p>
                          <div className="mt-2 flex items-center justify-between">
                            <div className="inline-flex items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)]">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateCartQuantity(item, item.quantity - 1)}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center hover:bg-[var(--color-surface-subtle)]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="tabular-nums px-2.5 text-xs font-bold">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => updateCartQuantity(item, item.quantity + 1)}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center hover:bg-[var(--color-surface-subtle)]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              aria-label="Remove from cart"
                              onClick={() => removeFromCart(item)}
                              className="cursor-pointer rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)]/70 p-5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[var(--color-text-secondary)]">Estimated Subtotal</span>
                  <span className="tabular-nums text-lg font-extrabold">
                    {formatINR(cartSubtotal)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                  Final totals, discounts &amp; shipping are verified server-side at checkout.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setCartOpen(false)
                      navigate('/cart')
                    }}
                  >
                    View Full Cart
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => {
                      setCartOpen(false)
                      navigate('/checkout')
                    }}
                  >
                    Checkout
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
