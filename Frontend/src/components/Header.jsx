import React, { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { toggleTheme } from '../store/uiSlice'
import { selectIsAuthenticated, logout } from '../store/authSlice'
import { openUpgrade, openBillingPortal } from '../store/billingSlice'
import LanguageSwitcher from './LanguageSwitcher'
import { useTranslation } from 'react-i18next'
import './Header.css'

const Header = React.memo(() => {
  const dispatch = useDispatch()
  const isAuthed = useSelector(selectIsAuthenticated)
  const user = useSelector(state => state.auth.user)
  const theme = useSelector(state => state.ui.theme)
  const { t } = useTranslation()
  const plan = useSelector(state => state.billing.plan)
  const canManageBilling = useSelector(state => state.billing.canManageBilling)
  const redirecting = useSelector(state => state.billing.redirecting)

  const handleToggleTheme = useCallback(() => {
    dispatch(toggleTheme())
  }, [dispatch])

  const handleLogout = useCallback(() => {
    dispatch(logout())
  }, [dispatch])

  const handleUpgrade = useCallback(() => {
    dispatch(openUpgrade())
  }, [dispatch])

  const handleManageBilling = useCallback(async () => {
    const result = await dispatch(openBillingPortal())
    if (openBillingPortal.fulfilled.match(result)) window.location.assign(result.payload)
  }, [dispatch])

  return (
    <header className="space-between">
      <div className="row">
        <Link to="/" className="title brand-link" style={{ textDecoration: 'none', color: 'inherit' }}>
          <img src="/favicon.svg" alt="" width="28" height="28" />
          {t('brand_name')}
        </Link>
        <LanguageSwitcher />
        <button
          className="btn ghost icon-btn"
          onClick={handleToggleTheme}
          aria-label={theme === 'dark' ? t('switch_to_light_mode') : t('switch_to_dark_mode')}
          title={theme === 'dark' ? t('switch_to_light_mode') : t('switch_to_dark_mode')}
        >
          {theme === 'dark' ? (
            // Sun: the theme you switch to
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg>
          )}
        </button>
      </div>
      {!isAuthed && (
        <nav className="site-nav">
          <a href="/#how">{t('nav_how')}</a>
          <a href="/#pricing">{t('nav_pricing')}</a>
          <a href="/#faq">{t('nav_faq')}</a>
        </nav>
      )}
      <div className="row">
        {isAuthed ? (
          <>
            {plan === 'pro' && <span className="pro-badge">{t('pro_badge')}</span>}
            {plan === 'free' && (
              <button className="btn primary" onClick={handleUpgrade}>
                ⭐ {t('upgrade')}
              </button>
            )}
            {plan === 'pro' && canManageBilling && (
              <button className="btn ghost" onClick={handleManageBilling} disabled={redirecting}>
                {t('manage_billing')}
              </button>
            )}
            <span className="subtitle" aria-label={user?.user_metadata?.full_name || user?.email}>
              {user?.user_metadata?.full_name || user?.email}
            </span>
            <button className="btn" onClick={handleLogout} aria-label={t('logout')}>
              {t('logout')}
            </button>
          </>
        ) : (
          <>
            <Link className="btn ghost" to="/login">
              {t('login')}
            </Link>
            <Link className="btn primary" to="/register">
              {t('register')}
            </Link>
          </>
        )}
      </div>
    </header>
  )
})

export default Header
