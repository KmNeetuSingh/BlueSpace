// Calendar dates as 'YYYY-MM-DD' strings. Due dates are stored as midnight UTC
// of the day, so the first 10 characters are the day itself.
const pad = (n) => String(n).padStart(2, '0')

// The user's own date, not UTC: "today" must flip at their midnight.
export function localToday() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const dateOnly = (value) => (value || '').slice(0, 10)

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const daysBetween = (from, to) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000)

export const formatDay = (iso, lang) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' })
