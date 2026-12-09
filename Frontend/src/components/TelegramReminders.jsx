import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { telegramAPI } from '../utils/api'
import './TelegramReminders.css'

const HOURS = Array.from({ length: 18 }, (_, i) => i + 5) // 5:00 to 22:00
const POLL_EVERY_MS = 3000
const POLL_FOR_MS = 3 * 60 * 1000

const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}
const errorOf = (err) => err.response?.data?.error || err.message
const formatHour = (hour, lang) =>
  new Date(2000, 0, 1, hour).toLocaleTimeString(lang === 'hi' ? 'hi-IN' : undefined, { hour: 'numeric', minute: '2-digit' })

// Sidebar card: connect Telegram, pick the reminder time, send a test.
// Hidden when the server has no bot configured.
export default function TelegramReminders() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language?.startsWith('hi') ? 'hi' : 'en'
  const [status, setStatus] = useState(null)
  const [linkUrl, setLinkUrl] = useState(null) // set while waiting for Start in Telegram
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null) // { kind: 'ok' | 'error', text }

  const load = useCallback(async () => {
    const { data } = await telegramAPI.status()
    setStatus(data)
    return data
  }, [])

  useEffect(() => {
    load().catch(() => setStatus({ configured: false }))
  }, [load])

  // Keep the bot's language and time zone in step with this browser.
  const linked = Boolean(status?.linked)
  const savedLang = status?.lang
  const savedZone = status?.timezone
  useEffect(() => {
    if (!linked) return
    const timezone = browserTimeZone()
    if (savedLang !== lang || savedZone !== timezone) {
      telegramAPI.update({ lang, timezone }).then((r) => setStatus(r.data)).catch(() => {})
    }
  }, [linked, savedLang, savedZone, lang])

  // After "Connect", check every few seconds whether Start was pressed.
  useEffect(() => {
    if (!linkUrl) return
    const stopAt = Date.now() + POLL_FOR_MS
    const timer = setInterval(async () => {
      if (Date.now() > stopAt) {
        clearInterval(timer)
        setLinkUrl(null)
        setNote({ kind: 'error', text: t('telegram_link_expired') })
        return
      }
      try {
        if ((await load()).linked) {
          clearInterval(timer)
          setLinkUrl(null)
          setNote({ kind: 'ok', text: t('telegram_connected_note') })
        }
      } catch {
        // try again on the next tick
      }
    }, POLL_EVERY_MS)
    return () => clearInterval(timer)
  }, [linkUrl, load, t])

  async function run(action, okText) {
    setBusy(true)
    setNote(null)
    try {
      await action()
      if (okText) setNote({ kind: 'ok', text: okText })
    } catch (err) {
      setNote({ kind: 'error', text: errorOf(err) })
    } finally {
      setBusy(false)
    }
  }

  const connect = () =>
    run(async () => {
      const { data } = await telegramAPI.link({ timezone: browserTimeZone(), lang, hour: status?.hour ?? 7 })
      setLinkUrl(data.url)
      window.open(data.url, '_blank', 'noopener') // the "Open Telegram" button covers blocked pop-ups
    })
  const update = (changes) => run(async () => setStatus((await telegramAPI.update(changes)).data))
  const sendNow = () => run(() => telegramAPI.test(), t('telegram_sent'))
  const disconnect = () => {
    if (!window.confirm(t('confirm_disconnect'))) return
    run(async () => {
      await telegramAPI.unlink()
      await load()
    })
  }

  if (!status?.configured) return null
  const hours = HOURS.includes(status.hour) ? HOURS : [...HOURS, status.hour].sort((a, b) => a - b)

  return (
    <div className="tg-card">
      <div className="tg-title">📬 {t('reminders_title')}</div>

      {!status.linked && !linkUrl && (
        <>
          <p className="tg-text">{t('reminders_pitch')}</p>
          <button className="btn primary tg-wide" onClick={connect} disabled={busy}>
            {t('connect_telegram')}
          </button>
        </>
      )}

      {!status.linked && linkUrl && (
        <>
          <p className="tg-text">{t('telegram_step2')}</p>
          <a className="btn primary tg-wide" href={linkUrl} target="_blank" rel="noopener noreferrer">
            {t('open_telegram')}
          </a>
          <p className="tg-muted">{t('telegram_waiting')}</p>
        </>
      )}

      {status.linked && (
        <>
          <p className={`tg-text ${status.enabled ? 'tg-on' : ''}`}>
            {status.enabled ? `✓ ${t('telegram_connected')}` : t('reminders_off')}
          </p>
          <label className="tg-row">
            <span>{t('reminder_time')}</span>
            <select
              className="select"
              value={status.hour}
              disabled={busy || !status.enabled}
              onChange={(e) => update({ hour: Number(e.target.value) })}
            >
              {hours.map((h) => (
                <option key={h} value={h}>{formatHour(h, lang)}</option>
              ))}
            </select>
          </label>
          <div className="tg-actions">
            {status.enabled ? (
              <button className="btn ghost small" onClick={sendNow} disabled={busy}>{t('send_now')}</button>
            ) : (
              <button className="btn primary small" onClick={() => update({ enabled: true })} disabled={busy}>
                {t('turn_on')}
              </button>
            )}
            <button className="btn ghost small" onClick={disconnect} disabled={busy}>{t('disconnect')}</button>
          </div>
        </>
      )}

      {note && <p className={`tg-note ${note.kind}`} role="status">{note.text}</p>}
    </div>
  )
}
