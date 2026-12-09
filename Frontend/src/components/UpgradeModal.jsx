import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { closeUpgrade, fetchPlans, startCheckout } from '../store/billingSlice'
import { PRICE, formatPrice, YEARLY_SAVING_PERCENT } from '../config/pricing'

export default function UpgradeModal() {
  const { t } = useTranslation()
  const dispatch = useDispatch()
  const { upgradeOpen, upgradeReason, offers, usage, plans, redirecting, error } = useSelector((s) => s.billing)
  const [billingInterval, setBillingInterval] = useState('monthly')

  useEffect(() => {
    if (upgradeOpen && !plans) dispatch(fetchPlans())
  }, [upgradeOpen, plans, dispatch])

  useEffect(() => {
    if (!upgradeOpen) return
    const onKey = (e) => e.key === 'Escape' && dispatch(closeUpgrade())
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [upgradeOpen, dispatch])

  if (!upgradeOpen) return null

  const interval = offers.yearly ? billingInterval : 'monthly'
  const quotaReached = usage && usage.used >= usage.limit
  const proLimit = plans?.pro?.aiPerMonth
  const proGoals = plans?.pro?.goals

  // Say why the screen opened, in terms of what the user was trying to do.
  const notice =
    upgradeReason === 'PRO_REQUIRED' ? t('upgrade_reason_fix')
      : upgradeReason === 'GOAL_LIMIT' ? t('upgrade_reason_goal_limit', { count: proGoals || 20 })
        : upgradeReason === 'QUOTA_EXCEEDED' || quotaReached ? t('ai_quota_reached')
          : null

  async function pay() {
    const result = await dispatch(startCheckout(interval))
    if (startCheckout.fulfilled.match(result)) window.location.assign(result.payload)
  }

  return (
    <div className="modal-backdrop" onClick={() => dispatch(closeUpgrade())}>
      <div
        className="modal card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-between">
          <h2 id="upgrade-title" style={{ margin: 0 }}>{t('upgrade_to_pro')}</h2>
          <button className="btn ghost" onClick={() => dispatch(closeUpgrade())} aria-label={t('close')}>✕</button>
        </div>

        {notice && <p className="notice">{notice}</p>}

        {offers.yearly && (
          <div className="interval-toggle" role="radiogroup" aria-label={t('billing_period')}>
            {['monthly', 'yearly'].map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={interval === option}
                className={interval === option ? 'active' : ''}
                onClick={() => setBillingInterval(option)}
              >
                {t(option === 'monthly' ? 'billed_monthly' : 'billed_yearly')}
                {option === 'yearly' && YEARLY_SAVING_PERCENT > 0 && (
                  <span className="save-tag">{t('yearly_saving', { percent: YEARLY_SAVING_PERCENT })}</span>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="price-big">
          {formatPrice(PRICE[interval])}
          <span>{t(interval === 'monthly' ? 'per_month' : 'per_year')}</span>
        </div>

        <ul className="plan-features">
          <li>{t('feature_everything_free')}</li>
          <li><strong>{t('feature_autofix')}</strong></li>
          <li>{t('feature_goals_pro', { count: proGoals || 20 })}</li>
          <li>{proLimit ? t('feature_ai_per_month', { count: proLimit }) : t('feature_more_ai')}</li>
          <li>{t('feature_cancel_anytime')}</li>
        </ul>

        {!offers.monthly && <p className="form-error">{t('payments_not_ready')}</p>}
        {error && <p className="form-error">{error}</p>}

        <button
          className="btn primary"
          style={{ width: '100%', padding: '12px 16px' }}
          disabled={redirecting || !offers.monthly}
          onClick={pay}
        >
          {redirecting ? t('redirecting') : t('continue_to_payment')}
        </button>
        <p className="fine-print">{t('payment_note')}</p>
      </div>
    </div>
  )
}
