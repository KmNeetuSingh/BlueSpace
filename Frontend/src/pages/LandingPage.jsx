import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { fetchPlans } from '../store/billingSlice'
import { PRICE, formatPrice } from '../config/pricing'

// Used until /billing/plans answers, and if it cannot be reached.
const DEFAULT_LIMITS = { free: 10, pro: 500, proGoals: 20 }

export default function LandingPage() {
  const { t } = useTranslation()
  const dispatch = useDispatch()
  const plans = useSelector(s => s.billing.plans)
  useEffect(() => { dispatch(fetchPlans()) }, [dispatch])

  const freeLimit = plans?.free?.aiPerMonth ?? DEFAULT_LIMITS.free
  const proLimit = plans?.pro?.aiPerMonth ?? DEFAULT_LIMITS.pro
  const proGoals = plans?.pro?.goals ?? DEFAULT_LIMITS.proGoals

  return (
    <div className="card" style={{ padding: '20px', overflow: 'hidden', margin: '40px auto' }}>
      <div className="hero">
        <div className="hero-content">
          <div className="badge">{t('hero_badge')}</div>
          <h1 className="hero-title">{t('hero_title')}</h1>
          <p className="hero-subtitle">{t('hero_subtitle')}</p>
          <div className="cta-row">
            <Link className="btn primary" to="/register">{t('cta_get_started')}</Link>
            <Link className="btn ghost" to="/login">{t('cta_have_account')}</Link>
          </div>
          <div className="landing-features" style={{ marginTop: '24px', display: 'flex', gap: '16px' }}>
            <div className="feature-box" style={{ flex: 1, padding: '12px', borderRadius: '8px', background: 'var(--panel)', color: 'var(--text)' }}>
              <h3 style={{ margin: '0 0 8px 0' }}>{t('feature_goal_plan')}</h3>
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted)' }}>{t('feature_goal_plan_desc')}</p>
            </div>
            <div className="feature-box" style={{ flex: 1, padding: '12px', borderRadius: '8px', background: 'var(--panel)', color: 'var(--text)' }}>
              <h3 style={{ margin: '0 0 8px 0' }}>{t('feature_self_fixing')}</h3>
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted)' }}>{t('feature_self_fixing_desc')}</p>
            </div>
            <div className="feature-box" style={{ flex: 1, padding: '12px', borderRadius: '8px', background: 'var(--panel)', color: 'var(--text)' }}>
              <h3 style={{ margin: '0 0 8px 0' }}>{t('feature_your_language')}</h3>
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted)' }}>{t('feature_your_language_desc')}</p>
            </div>
          </div>
        </div>
        <div className="hero-art" aria-hidden>
          <div className="video-grid">
            <video className="hero-video" autoPlay muted loop playsInline src="/Todo.mp4" />
          </div>
        </div>
      </div>

      <section className="pricing" aria-labelledby="pricing-title">
        <h2 id="pricing-title">{t('pricing_title')}</h2>
        <p className="hero-subtitle">{t('pricing_subtitle')}</p>
        <div className="pricing-grid">
          <div className="price-card">
            <h3>{t('plan_free')}</h3>
            <div className="price-big">{formatPrice(0)}<span>{t('per_month')}</span></div>
            <ul className="plan-features">
              <li>{t('feature_goals_free')}</li>
              <li>{t('feature_unlimited_tasks')}</li>
              <li>{t('feature_ai_per_month', { count: freeLimit })}</li>
              <li>{t('feature_languages')}</li>
            </ul>
            <Link className="btn ghost" to="/register">{t('cta_get_started')}</Link>
          </div>
          <div className="price-card featured">
            <h3>{t('plan_pro')}</h3>
            <div className="price-big">{formatPrice(PRICE.monthly)}<span>{t('per_month')}</span></div>
            <ul className="plan-features">
              <li>{t('feature_everything_free')}</li>
              <li><strong>{t('feature_autofix')}</strong></li>
              <li>{t('feature_goals_pro', { count: proGoals })}</li>
              <li>{t('feature_ai_per_month', { count: proLimit })}</li>
              <li>{t('feature_cancel_anytime')}</li>
            </ul>
            <Link className="btn primary" to="/register">{t('cta_start_free_upgrade')}</Link>
          </div>
        </div>
      </section>
    </div>
  )
}
