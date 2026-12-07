import { createContext, useContext, useEffect, useState } from 'react'

const MESSAGES = {
  en: {
    adminPortal: 'Admin Panel',
    signOut: 'Sign Out',
    dashboard: 'Dashboard',
    products: 'Products',
    brands: 'Brands',
    categories: 'Categories',
    suppliers: 'Suppliers',
    inventory: 'Inventory',
    taxes: 'GST & Tax',
    coupons: 'Coupons',
    orders: 'Orders',
    payments: 'Payments & Invoices',
    customers: 'Customers',
    staff: 'Staff & Roles',
    banners: 'Banners',
    shipping: 'Shipping',
    settings: 'Website Settings',
    notifications: 'Notifications & Logs',
    groupOverview: 'Overview',
    groupCatalogue: 'Catalogue',
    groupCommerce: 'Sales & Orders',
    groupAdmin: 'Administration',
  },
  hi: {
    adminPortal: 'एडमिन पैनल',
    signOut: 'साइन आउट',
    dashboard: 'डैशबोर्ड',
    products: 'उत्पाद',
    brands: 'ब्रांड',
    categories: 'श्रेणियाँ',
    suppliers: 'आपूर्तिकर्ता',
    inventory: 'इन्वेंटरी',
    taxes: 'GST और टैक्स',
    coupons: 'कूपन',
    orders: 'ऑर्डर',
    payments: 'भुगतान और चालान',
    customers: 'ग्राहक',
    staff: 'स्टाफ और भूमिकाएँ',
    banners: 'बैनर',
    shipping: 'शिपिंग',
    settings: 'वेबसाइट सेटिंग्स',
    notifications: 'सूचनाएँ और लॉग',
    groupOverview: 'अवलोकन',
    groupCatalogue: 'कैटलॉग',
    groupCommerce: 'बिक्री और ऑर्डर',
    groupAdmin: 'प्रशासन',
  },
}

const I18nContext = createContext(null)
const STORAGE_KEY = 'buyzen_admin_lang'

function getInitialLanguage() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'hi') return saved
  } catch {
    // Ignore storage errors
  }
  return 'en'
}

export function I18nProvider({ children }) {
  const [language, setLanguage] = useState(getInitialLanguage)

  useEffect(() => {
    document.documentElement.lang = language
    try {
      window.localStorage.setItem(STORAGE_KEY, language)
    } catch {
      // Ignore storage errors
    }
  }, [language])

  const t = (key) => MESSAGES[language]?.[key] || MESSAGES.en[key] || key

  return (
    <I18nContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider')
  return ctx
}
