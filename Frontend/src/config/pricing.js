// Prices shown on the landing page and upgrade screen. Keep them equal to the
// products in your Dodo Payments dashboard: Dodo charges what is set there, and
// shows each buyer their local currency at checkout.
export const PRICE = {
  currency: '$',
  monthly: 4.99,
  yearly: 39,
}

export const formatPrice = (amount) =>
  `${PRICE.currency}${Number.isInteger(amount) ? amount : amount.toFixed(2)}`

// Shown as "Save 35%" next to the yearly option.
export const YEARLY_SAVING_PERCENT = Math.round((1 - PRICE.yearly / (PRICE.monthly * 12)) * 100)
