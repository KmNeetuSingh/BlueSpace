import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { fetchBillingStatus } from '../store/billingSlice'

const POLL_EVERY_MS = 2000
const POLL_TIMES = 10

// Dodo sends the buyer back to /?checkout=success. The webhook that switches on
// Pro can arrive a few seconds later, so check the plan a few times before
// saying it is active.
export default function CheckoutReturnBanner() {
  const { t } = useTranslation()
  const dispatch = useDispatch()
  const location = useLocation()
  const navigate = useNavigate()
  const [state, setState] = useState(null) // null | 'waiting' | 'active' | 'pending'

  useEffect(() => {
    if (new URLSearchParams(location.search).get('checkout') !== 'success') return
    setState('waiting')
    navigate(location.pathname, { replace: true }) // drop the query so a refresh doesn't repeat this
  }, [location.search, location.pathname, navigate])

  // Kept apart from the effect above: removing the query re-runs that one, and
  // its cleanup would cancel the polling.
  useEffect(() => {
    if (state !== 'waiting') return
    let cancelled = false
    ;(async () => {
      for (let i = 0; i < POLL_TIMES && !cancelled; i++) {
        const result = await dispatch(fetchBillingStatus())
        if (result.payload?.plan === 'pro') {
          if (!cancelled) setState('active')
          return
        }
        await new Promise((r) => setTimeout(r, POLL_EVERY_MS))
      }
      if (!cancelled) setState('pending')
    })()
    return () => { cancelled = true }
  }, [state, dispatch])

  if (!state) return null
  return (
    <div className={`checkout-banner ${state === 'active' ? 'success' : ''}`} role="status">
      <span>{state === 'active' ? t('welcome_pro') : t('payment_pending')}</span>
      {state !== 'waiting' && (
        <button className="btn ghost" onClick={() => setState(null)} aria-label={t('close')}>✕</button>
      )}
    </div>
  )
}
