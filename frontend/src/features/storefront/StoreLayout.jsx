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
  const searchInputRef = useRef(null)

  // Fetch public business_settings & shipping_settings for dynamic utility bar and footer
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

  // Global keyboard shortcuts: '/' focuses search, 'Escape' closes overlays
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setCartOpen(false)
        setMobileMenuOpen(false)
        setSearchFocused(false)
        return
      }
      if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '') &&
        !document.activeElement?.isContentEditable
      ) {
        e.preventDefault()
        searchInputRef.current?.focus()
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
    { to: '/deals', label: language === 'hi' ? 'ऑफ़र' : 'Deals', accent: true },
    { to: '/support', label: language === 'hi' ? 'सहायता' : 'Support' },
  ]

  const shippingInfo = storeMeta.shipping
  const announcementText = (() => {
    if (
      shippingInfo?.is_active &&
      shippingInfo.shipping_mode === 'threshold_free' &&
      shippingInfo.free_shipping_threshold_inr
    ) {
      return language === 'hi'
        ? `₹${Number(shippingInfo.free_shipping_threshold_inr).toLocaleString('en-IN')} से अधिक के ऑर्डर पर मुफ़्त डिलीवरी · लाइव स्टॉक`
        : `FREE SHIPPING ABOVE ${formatINR(shippingInfo.free_shipping_threshold_inr)} · LIVE VERIFIED STOCK`
    }
    if (shippingInfo?.is_active && shippingInfo.shipping_mode === 'flat_rate') {
      return language === 'hi'
        ? `फ्लैट डिलीवरी शुल्क ${formatINR(shippingInfo.flat_rate_inr || 0)} · पूरे भारत में इलेक्ट्रॉनिक्स`
        : `FLAT INDIA SHIPPING ${formatINR(shippingInfo.flat_rate_inr || 0)} · MULTI-BRAND HARDWARE`
    }
    return language === 'hi'
      ? `${storeMeta.business?.store_name || 'BUYZEN'} · मल्टी-ब्रांड इलेक्ट्रॉनिक्स · भारत`
      : `${storeMeta.business?.store_name || 'BUYZEN'} · ${storeMeta.business?.tagline || 'SHOP SMARTER. LIVE BETTER.'} · MULTI-BRAND ELECTRONICS`
  })()

  const showDropdown =
    searchFocused &&
    (searchQuery.trim().length >= 2 || (searchQuery.trim().length === 0 && recentSearches.length > 0))

  return (
    <div className="buyzen-arch-shell flex min-h-screen flex-col text-[var(--color-text-primary)]">
      {/* Skip Navigation Link for Keyboard Users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[var(--radius-sm)] focus:bg-[var(--color-signal-lime)] focus:px-3 focus:py-2 focus:text-xs focus:font-bold focus:text-[#0b0f17]"
      >
        Skip to main content
      </a>

      {/* TOP UTILITY BAR — Precision Telemetry Strip */}
      <div className="border-b border-white/10 bg-[var(--color-utility-bar)] text-[#F4F6FA]">
        <div className="mx-auto flex min-h-9 max-w-[var(--container-max)] flex-wrap items-center justify-between gap-2 px-4 py-1 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="buyzen-live-dot" aria-hidden="true" />
            <span className="font-mono-tech truncate text-[10.5px] font-medium tracking-[0.06em] text-[#D7DEE9] uppercase">
              {announcementText}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="font-mono-tech hidden items-center gap-1.5 border-r border-white/12 pr-3 text-[10.5px] font-semibold tracking-[0.06em] text-[#B8FF2C] uppercase md:inline-flex">
              INR (₹) · INDIA
            </span>

            {staff?.is_active && (
              <Link
                to="/admin"
                className="font-mono-tech inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[#B8FF2C]/35 bg-[#B8FF2C]/10 px-2 py-0.5 text-[10.5px] font-semibold text-[#B8FF2C] uppercase transition-colors hover:bg-[#B8FF2C] hover:text-[#0B0F17]"
              >
                <Shield className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                Admin
              </Link>
            )}

            <label className="inline-flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5 text-[#A3AEC2]" strokeWidth={1.5} aria-hidden="true" />
              <span className="sr-only">Language</span>
              <select
                aria-label="Website language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="font-mono-tech cursor-pointer bg-transparent text-[11px] font-semibold text-[#F4F6FA] focus:outline-none"
              >
                <option value="en" className="bg-[#0B0F17] text-[#F4F6FA]">EN</option>
                <option value="hi" className="bg-[#0B0F17] text-[#F4F6FA]">हिंदी</option>
              </select>
            </label>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              title={theme === 'light' ? 'Obsidian dark mode' : 'Aluminum light mode'}
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-white/15 text-[#F4F6FA] transition-colors hover:border-[#B8FF2C] hover:text-[#B8FF2C]"
            >
              {theme === 'light' ? (
                <Moon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-[#B8FF2C]" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* STICKY ARCHITECTURAL HEADER */}
      <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-surface)] backdrop-blur-md">
        <div className="mx-auto flex min-h-[68px] max-w-[var(--container-max)] items-center justify-between gap-3 px-4 sm:px-6">
          {/* Left: Mobile Trigger + Brand Lockup */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] text-[var(--color-text-primary)] lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </button>

            <Link
              to="/"
              className="group inline-flex shrink-0 items-center gap-2.5 focus-visible:outline-offset-4"
            >
              <span className="inline-flex items-center rounded-[var(--radius-sm)] bg-white px-2 py-1 ring-1 ring-black/10 transition-transform duration-150 group-hover:-translate-y-px">
                <img
                  src="/brand/buyzen-logo.png"
                  alt="BUYZEN — Shop Smarter. Live Better."
                  className="h-6 w-auto object-contain sm:h-7"
                />
              </span>
              <span className="hidden flex-col leading-none xl:flex">
                <span className="font-mono-tech text-[9.5px] font-semibold tracking-[0.14em] text-[var(--color-text-muted)] uppercase">
                  Electronics · IN
                </span>
                <span className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-[var(--color-text-secondary)]">
                  <span className="h-1.5 w-1.5 bg-[var(--color-signal-lime)]" aria-hidden="true" />
                  Live Inventory
                </span>
              </span>
            </Link>
          </div>

          {/* Primary Navigation — Hairline Underline Indicator */}
          <nav aria-label="Store navigation" className="hidden items-center gap-0.5 lg:flex">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  [
                    'group relative inline-flex h-[68px] items-center px-3 text-[13px] font-semibold tracking-[-0.01em] transition-colors',
                    isActive
                      ? 'text-[var(--color-text-primary)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
                  ].join(' ')
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      {link.accent && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-[var(--color-signal-amber)]"
                          aria-hidden="true"
                        />
                      )}
                      {link.label}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-2 bottom-0 h-[2px] origin-left transition-transform duration-200 ease-[var(--ease-standard)] ${
                        link.accent ? 'bg-[var(--color-signal-amber)]' : 'bg-[var(--color-signal-lime)]'
                      } ${isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'}`}
                    />
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          {/* Instant Debounced Hardware Search Bar */}
          <div ref={searchWrapRef} className="relative hidden max-w-md flex-1 md:block">
            <form onSubmit={handleSearch} role="search" className="relative flex w-full items-center">
              <Search
                className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--color-text-muted)]"
                strokeWidth={1.6}
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={
                  language === 'hi'
                    ? 'स्मार्टफोन, लैपटॉप, गेमिंग खोजें…'
                    : 'Search phones, OLED laptops, ASUS, TP-Link…'
                }
                aria-label="Search products"
                aria-expanded={showDropdown}
                aria-autocomplete="list"
                className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-inset)] pr-14 pl-9.5 text-[13px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-colors focus:border-[var(--color-brand-primary)] focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery('')
                    setSuggestions([])
                  }}
                  className="absolute right-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="font-mono-tech pointer-events-none absolute right-2.5 hidden rounded-[3px] border border-[var(--color-border-strong)] bg-[var(--color-surface-solid)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)] lg:inline"
                >
                  /
                </kbd>
              )}
            </form>

            {showDropdown && (
              <div
                role="listbox"
                className="absolute top-11.5 right-0 left-0 z-50 overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-solid)] shadow-[var(--shadow-drawer)]"
              >
                {searchQuery.trim().length >= 2 ? (
                  loadingSuggestions ? (
                    <p className="font-mono-tech px-4 py-3 text-[11px] text-[var(--color-text-muted)] uppercase">
                      Querying inventory…
                    </p>
                  ) : suggestions.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-[var(--color-text-secondary)]">
                      No instant matches. Press{' '}
                      <kbd className="font-mono-tech rounded border border-[var(--color-border-strong)] px-1">
                        Enter
                      </kbd>{' '}
                      to search full catalogue.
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
                              className={`flex w-full cursor-pointer items-center gap-3 border-b border-[var(--color-border)] px-3.5 py-2.5 text-left transition-colors last:border-b-0 ${
                                idx === activeIndex
                                  ? 'bg-[var(--color-brand-soft)]'
                                  : 'hover:bg-[var(--color-surface-subtle)]'
                              }`}
                            >
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-studio-bay)] p-1">
                                {thumb ? (
                                  <img src={thumb} alt="" className="max-h-full max-w-full object-contain mix-blend-multiply" />
                                ) : (
                                  <Search className="h-3.5 w-3.5 text-slate-500" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                                  {item.name}
                                </p>
                                <p className="font-mono-tech text-[10px] tracking-[0.06em] text-[var(--color-text-muted)] uppercase">
                                  {item.brands?.name || 'BUYZEN'}
                                </p>
                              </div>
                              <span className="font-mono-tech text-xs font-bold text-[var(--color-brand-primary)]">
                                {formatINR(item.selling_price)}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                      <li className="border-t border-[var(--color-border-strong)] bg-[var(--color-surface-inset)]">
                        <button
                          type="button"
                          onClick={() => submitSearch(searchQuery)}
                          className="font-mono-tech flex w-full cursor-pointer items-center justify-between px-4 py-2.5 text-[11px] font-semibold text-[var(--color-brand-primary)] uppercase hover:bg-[var(--color-brand-soft)]"
                        >
                          <span>All results for &ldquo;{searchQuery.trim()}&rdquo;</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    </ul>
                  )
                ) : (
                  <div className="p-3">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="font-mono-tech text-[10px] font-semibold tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
                        Recent Queries
                      </span>
                      <button
                        type="button"
                        onClick={clearRecentSearches}
                        className="font-mono-tech cursor-pointer text-[10px] font-semibold text-[var(--color-brand-primary)] uppercase hover:underline"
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
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-inset)] px-2.5 py-1 text-xs font-medium hover:border-[var(--color-brand-primary)]"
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

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5">
            <Link
              to="/compare"
              aria-label={`Compare products, ${compareIds.length} selected`}
              className="relative hidden h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-transparent text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)] sm:inline-flex"
            >
              <GitCompareArrows className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
              {compareIds.length > 0 && (
                <span className="font-mono-tech absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-[3px] bg-[var(--color-text-primary)] px-1 text-[9.5px] font-bold text-[var(--color-inverse-text)]">
                  {compareIds.length}
                </span>
              )}
            </Link>

            <Link
              to="/wishlist"
              aria-label={`Wishlist, ${wishlistIds.length} items`}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-transparent text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
            >
              <Heart className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
              {wishlistIds.length > 0 && (
                <span className="font-mono-tech absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-[3px] bg-[var(--color-signal-amber)] px-1 text-[9.5px] font-bold text-[#0b0f17]">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <Link
              to={user ? '/account' : '/login'}
              aria-label={user ? 'My account' : 'Sign in'}
              className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-md)] border border-transparent px-2.5 text-xs font-semibold text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
            >
              <User className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
              <span className="hidden xl:inline">{user ? 'Account' : 'Sign In'}</span>
            </Link>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Open shopping cart, ${cartCount} items`}
              className="relative inline-flex h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-signal-lime)] px-3.5 text-xs font-bold text-[#0b0f17] transition-transform duration-150 ease-[var(--ease-standard)] hover:bg-[var(--color-signal-lime-hover)] active:scale-[0.97]"
            >
              <ShoppingCart className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span className="hidden tracking-[-0.01em] sm:inline">Cart</span>
              <span className="font-mono-tech flex h-5 min-w-5 items-center justify-center rounded-[3px] bg-[#0b0f17] px-1.5 text-[10.5px] font-bold text-[#b8ff2c]">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1">
        <div key={location.pathname + location.search} className="buyzen-page-enter">
          <Outlet />
        </div>
      </main>

      {/* Architectural Dark Obsidian Footer */}
      <footer className="mt-20 border-t border-[var(--color-border-strong)] bg-[#070A10] text-[#A3AEC2]">
        <div className="mx-auto max-w-[var(--container-max)] px-4 py-14 sm:px-6">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <Link to="/" className="inline-flex rounded-[var(--radius-sm)] bg-white px-2.5 py-1.5">
                <img src="/brand/buyzen-logo.png" alt="BUYZEN" className="h-7 w-auto" />
              </Link>
              <p className="font-mono-tech mt-4 text-[10.5px] font-semibold tracking-[0.12em] text-[#B8FF2C] uppercase">
                Multi-Brand Electronics · India
              </p>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#A3AEC2]">
                {storeMeta.business?.store_name || 'BUYZEN'} — curated smartphones, OLED laptops,
                gaming peripherals, wireless audio, and networking gear with transparent INR (₹) pricing.
              </p>
              <div className="font-mono-tech mt-5 space-y-1.5 border-l-2 border-[#B8FF2C]/50 pl-3 text-[11px] text-[#A3AEC2]">
                <p>
                  EMAIL:{' '}
                  <span className="text-[#F4F6FA]">
                    {storeMeta.business?.support_email || 'Configure in Admin Settings'}
                  </span>
                </p>
                <p>
                  PHONE:{' '}
                  <span className="text-[#F4F6FA]">
                    {storeMeta.business?.support_phone || 'Configure in Admin Settings'}
                  </span>
                </p>
              </div>
            </div>

            <div className="lg:col-span-2 lg:col-start-6">
              <h3 className="font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[#F4F6FA] uppercase">
                01 / Departments
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/category/mobiles" className="transition-colors hover:text-[#B8FF2C]">Mobiles &amp; Tablets</Link></li>
                <li><Link to="/category/computers" className="transition-colors hover:text-[#B8FF2C]">Laptops &amp; Displays</Link></li>
                <li><Link to="/category/gaming" className="transition-colors hover:text-[#B8FF2C]">Gaming Hardware</Link></li>
                <li><Link to="/category/audio" className="transition-colors hover:text-[#B8FF2C]">Wireless Audio</Link></li>
                <li><Link to="/category/smart-devices" className="transition-colors hover:text-[#B8FF2C]">Smart Devices</Link></li>
                <li><Link to="/category/networking" className="transition-colors hover:text-[#B8FF2C]">Networking Gear</Link></li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[#F4F6FA] uppercase">
                02 / Storefront
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/shop" className="transition-colors hover:text-[#B8FF2C]">Browse Catalogue</Link></li>
                <li><Link to="/deals" className="transition-colors hover:text-[#FF6B2C]">Active Deals</Link></li>
                <li><Link to="/cart" className="transition-colors hover:text-[#B8FF2C]">Shopping Cart</Link></li>
                <li><Link to="/wishlist" className="transition-colors hover:text-[#B8FF2C]">Wishlist</Link></li>
                <li><Link to="/compare" className="transition-colors hover:text-[#B8FF2C]">Compare Specs</Link></li>
                <li><Link to="/account" className="transition-colors hover:text-[#B8FF2C]">Orders &amp; Invoices</Link></li>
              </ul>
            </div>

            <div className="lg:col-span-3">
              <h3 className="font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[#F4F6FA] uppercase">
                03 / Support &amp; Policies
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/support" className="transition-colors hover:text-[#B8FF2C]">Customer Support</Link></li>
                <li><Link to="/policies/shipping" className="transition-colors hover:text-[#B8FF2C]">Shipping Information</Link></li>
                <li><Link to="/policies/returns" className="transition-colors hover:text-[#B8FF2C]">Return &amp; Refund Policy</Link></li>
                <li><Link to="/policies/privacy" className="transition-colors hover:text-[#B8FF2C]">Privacy Policy</Link></li>
                <li><Link to="/policies/terms" className="transition-colors hover:text-[#B8FF2C]">Terms &amp; Conditions</Link></li>
                <li><Link to="/admin/login" className="font-mono-tech text-xs text-[#B8FF2C] hover:underline">Admin Console →</Link></li>
              </ul>
            </div>
          </div>

          <div className="font-mono-tech mt-12 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-[11px] text-[#6C7890] uppercase sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} {storeMeta.business?.store_name || 'BUYZEN'} Electronics. All rights reserved.</p>
            <p className="text-[#A3AEC2]">INR (₹) · INDIA · EN / हिंदी</p>
          </div>
        </div>
      </footer>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Store menu">
          <div
            className="buyzen-backdrop-enter fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="buyzen-drawer-enter fixed inset-y-0 left-0 flex w-76 max-w-[85vw] flex-col border-r border-[var(--color-border-strong)] bg-[var(--color-surface-solid)] p-5 shadow-[var(--shadow-drawer)]">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-4">
              <div className="rounded-[var(--radius-sm)] bg-white px-2.5 py-1">
                <img src="/brand/buyzen-logo.png" alt="BUYZEN" className="h-6 w-auto" />
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] hover:border-[var(--color-brand-primary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <form onSubmit={handleSearch} className="mt-4">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products…"
                className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-inset)] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
              />
            </form>
            <nav className="mt-4 flex flex-col gap-1 overflow-y-auto">
              {navLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-brand-soft)]"
                >
                  {link.label}
                </NavLink>
              ))}
              <div className="my-2 border-t border-[var(--color-border)]" />
              <Link
                to="/cart"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-brand-soft)]"
              >
                <span>Shopping Cart</span>
                <span className="font-mono-tech text-xs font-bold text-[var(--color-brand-primary)]">{cartCount}</span>
              </Link>
              <Link
                to="/compare"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-brand-soft)]"
              >
                <span>Compare Specs</span>
                <span className="font-mono-tech text-xs font-bold text-[var(--color-text-secondary)]">{compareIds.length}</span>
              </Link>
              <Link
                to="/wishlist"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-brand-soft)]"
              >
                <span>Wishlist</span>
                <span className="font-mono-tech text-xs font-bold text-[var(--color-signal-amber)]">{wishlistIds.length}</span>
              </Link>
              <Link
                to={user ? '/account' : '/login'}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-brand-soft)]"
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
            className="buyzen-backdrop-enter fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setCartOpen(false)}
          />
          <div className="buyzen-drawer-enter-right relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--color-border-strong)] bg-[var(--color-surface-solid)] shadow-[var(--shadow-drawer)]">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="h-4.5 w-4.5 text-[var(--color-brand-primary)]" strokeWidth={1.75} />
                <h2 className="font-display text-base font-bold tracking-tight">
                  Shopping Cart{' '}
                  <span className="font-mono-tech ml-1 text-xs text-[var(--color-text-muted)]">
                    [{cartCount}]
                  </span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close cart"
                className="flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] hover:border-[var(--color-brand-primary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {cartItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <ShoppingCart className="mb-3 h-10 w-10 text-[var(--color-text-muted)]" strokeWidth={1.25} />
                  <p className="font-display text-sm font-bold">Your cart is empty</p>
                  <p className="mt-1 max-w-xs text-xs text-[var(--color-text-secondary)]">
                    Explore verified multi-brand electronics across all 7 departments.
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
                    Browse Catalogue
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
                        className="flex gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-inset)] p-3"
                      >
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-studio-bay)] p-1.5">
                          {thumb ? (
                            <img src={thumb} alt={product.name} className="max-h-full max-w-full object-contain mix-blend-multiply" />
                          ) : (
                            <span className="font-mono-tech text-[10px] text-slate-500">NO IMG</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/product/${product.slug}`}
                            onClick={() => setCartOpen(false)}
                            className="line-clamp-1 text-sm font-semibold hover:text-[var(--color-brand-primary)]"
                          >
                            {product.name}
                          </Link>
                          {item.product_variants?.variant_name && (
                            <p className="font-mono-tech mt-0.5 text-[10.5px] text-[var(--color-text-muted)]">
                              {item.product_variants.variant_name}
                            </p>
                          )}
                          <p className="font-mono-tech mt-1 text-sm font-bold text-[var(--color-text-primary)]">
                            {formatINR(price)}
                          </p>
                          <div className="mt-2 flex items-center justify-between">
                            <div className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-solid)]">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateCartQuantity(item, item.quantity - 1)}
                                className="flex h-7 w-7 cursor-pointer items-center justify-center hover:bg-[var(--color-surface-subtle)]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="font-mono-tech px-2.5 text-xs font-bold">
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
                              className="cursor-pointer rounded-[var(--radius-sm)] p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)]"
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
              <div className="border-t border-[var(--color-border-strong)] bg-[var(--color-surface-inset)] p-5">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono-tech text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-secondary)] uppercase">
                    Estimated Subtotal
                  </span>
                  <span className="font-display tabular-nums text-xl font-bold text-[var(--color-text-primary)]">
                    {formatINR(cartSubtotal)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                  Final GST, coupons &amp; shipping are verified server-side at checkout.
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
                    View Cart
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
