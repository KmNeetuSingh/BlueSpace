import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Trans, useTranslation } from 'react-i18next'
import { fetchPlans } from '../store/billingSlice'
import { PRICE, formatPrice } from '../config/pricing'
import PlanPreview from '../components/PlanPreview'
import { SITE } from '../config/site'

// Used until /billing/plans answers, and if it cannot be reached.
const DEFAULT_LIMITS = { free: 10, pro: 500, proGoals: 20 }
const FAQ = ['free', 'miss', 'lang', 'refund', 'cancel']

export default function LandingPage() {
  const { t } = useTranslation()
  const dispatch = useDispatch()
  const plans = useSelector(s => s.billing.plans)
  useEffect(() => { dispatch(fetchPlans()) }, [dispatch])

  const freeLimit = plans?.free?.aiPerMonth ?? DEFAULT_LIMITS.free
  const proLimit = plans?.pro?.aiPerMonth ?? DEFAULT_LIMITS.pro
  const proGoals = plans?.pro?.goals ?? DEFAULT_LIMITS.proGoals

  return (
    <div className="landing">
      <section className="lp-hero">
        <div className="lp-copy">
          <p className="lp-chip">{t('hero_badge')}</p>
          <h1 className="lp-title">{t('hero_title')}</h1>
          <p className="lp-lede">{t('hero_subtitle')}</p>
          <div className="lp-ctas">
            <Link className="btn primary lp-cta" to="/register">{t('cta_get_started')}</Link>
            <Link className="btn ghost lp-cta" to="/login">{t('cta_have_account')}</Link>
          </div>
          <p className="lp-reassure">{t('hero_reassure')}</p>
        </div>
        <div className="lp-demo">
          <PlanPreview />
        </div>
      </section>

      <section className="lp-features">
        <div className="lp-feature">
          <span className="lp-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></svg>
          </span>
          <h3>{t('feature_goal_plan')}</h3>
          <p>{t('feature_goal_plan_desc')}</p>
        </div>
        <div className="lp-feature">
          <span className="lp-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8" /><path d="M4 3v5h5" /><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16" /><path d="M20 21v-5h-5" /></svg>
          </span>
          <h3>{t('feature_self_fixing')}</h3>
          <p>{t('feature_self_fixing_desc')}</p>
        </div>
        <div className="lp-feature">
          <span className="lp-icon lp-icon-text" aria-hidden="true">अ</span>
          <h3>{t('feature_your_language')}</h3>
          <p>{t('feature_your_language_desc')}</p>
        </div>
      </section>

      <section id="how" className="lp-section" aria-labelledby="how-title">
        <h2 id="how-title" className="lp-h2">{t('how_title')}</h2>
        <ol className="lp-steps">
          {[1, 2, 3].map(n => (
            <li key={n} className="lp-step">
              <span className="lp-step-num" aria-hidden="true">{n}</span>
              <h3>{t(`how_${n}_title`)}</h3>
              <p>{t(`how_${n}_desc`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="pricing" className="pricing" aria-labelledby="pricing-title">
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
        <p className="pricing-trust">
          <Trans
            i18nKey="pricing_trust"
            values={{ days: SITE.refundDays }}
            components={{ refund: <Link to="/refund-policy" /> }}
          />
        </p>
      </section>

      <section id="faq" className="lp-section lp-faq" aria-labelledby="faq-title">
        <h2 id="faq-title" className="lp-h2">{t('faq_title')}</h2>
        <div className="lp-faq-list">
          {FAQ.map(key => (
            <details key={key}>
              <summary>{t(`faq_${key}_q`)}</summary>
              <p>{t(`faq_${key}_a`, { count: freeLimit, days: SITE.refundDays })}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="lp-final">
        <h2 className="lp-h2">{t('final_title')}</h2>
        <Link className="btn primary lp-cta" to="/register">{t('cta_get_started')}</Link>
        <p className="lp-reassure">{t('hero_reassure')}</p>
      </section>

      <footer className="lp-footer">
        <span>© {new Date().getFullYear()} {t('brand_name')}</span>
        <nav className="lp-footer-links">
          <a href="#how">{t('nav_how')}</a>
          <a href="#pricing">{t('nav_pricing')}</a>
          <a href="#faq">{t('nav_faq')}</a>
          <Link to="/login">{t('login')}</Link>
        </nav>
        <nav className="lp-footer-links">
          <Link to="/terms">{t('footer_terms')}</Link>
          <Link to="/privacy">{t('footer_privacy')}</Link>
          <Link to="/refund-policy">{t('footer_refunds')}</Link>
          <Link to="/contact">{t('footer_contact')}</Link>
        </nav>
      </footer>
    </div>
  )
}
