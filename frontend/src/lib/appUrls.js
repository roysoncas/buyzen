/**
 * Centralized canonical URL configuration and validation for BUYZEN.
 * Reads VITE_APP_URL (never hardcodes domains across components).
 */

export function validateAppUrl(rawUrl, { isProduction = false } = {}) {
  const cleaned = String(rawUrl || '').trim().replace(/\/+$/, '')
  if (!cleaned) {
    return { valid: false, url: '', reason: 'VITE_APP_URL is empty.' }
  }
  let parsed
  try {
    parsed = new URL(cleaned)
  } catch {
    return { valid: false, url: cleaned, reason: 'VITE_APP_URL is not a valid URL.' }
  }

  if (parsed.pathname && parsed.pathname !== '/') {
    return { valid: false, url: cleaned, reason: 'VITE_APP_URL must not contain a trailing path.' }
  }
  if (isProduction) {
    if (parsed.protocol !== 'https:') {
      return { valid: false, url: cleaned, reason: 'Production VITE_APP_URL must use HTTPS.' }
    }
    if (['localhost', '127.0.0.1', '0.0.0.0'].includes(parsed.hostname)) {
      return { valid: false, url: cleaned, reason: 'Production VITE_APP_URL must not point to localhost.' }
    }
  }
  return { valid: true, url: `${parsed.protocol}//${parsed.host}`, reason: null }
}

export function getCanonicalAppUrl() {
  const envUrl = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_APP_URL : ''
  const isProd = typeof import.meta !== 'undefined' ? Boolean(import.meta.env?.PROD) : false
  const check = validateAppUrl(envUrl, { isProduction: isProd })
  if (check.valid) return check.url
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '')
  }
  return ''
}

export function buildAppUrl(path = '/') {
  const base = getCanonicalAppUrl()
  const cleanPath = String(path || '/').startsWith('/') ? path : `/${path}`
  return `${base}${cleanPath}`
}

export function buildOrderTrackingUrl(orderId) {
  return buildAppUrl(`/account/orders/${encodeURIComponent(orderId)}`)
}

export function buildPasswordResetUrl() {
  return buildAppUrl('/reset-password')
}
