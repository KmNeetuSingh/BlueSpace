import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { addDays, formatDay, localToday } from '../utils/dates'
import './PlanPreview.css'

const TASKS = ['preview_task_1', 'preview_task_2', 'preview_task_3', 'preview_task_4']
const SLOTS = TASKS.length + 1
const FIX_DELAY_MS = 1800
const DEADLINE_IN_DAYS = 48

// Landing-page demo of the product's main promise. Yesterday's task was missed;
// a moment later it moves to today, the rest of the plan shifts one day, and
// the deadline stays where it was. Plays once on load; "Replay" runs it again.
export default function PlanPreview() {
  const { t, i18n } = useTranslation()
  const [fixed, setFixed] = useState(false)
  const [run, setRun] = useState(0)

  useEffect(() => {
    setFixed(false)
    const timer = setTimeout(() => setFixed(true), FIX_DELAY_MS)
    return () => clearTimeout(timer)
  }, [run])

  const lang = i18n.language
  const today = localToday()
  const deadline = formatDay(addDays(today, DEADLINE_IN_DAYS), lang)

  // Slot 0 is yesterday, slot 1 today, and so on.
  const slotLabel = (slot) => {
    if (slot === 1) return t('today')
    if (slot === 2) return t('tomorrow')
    return formatDay(addDays(today, slot - 1), lang)
  }

  return (
    <figure className="plan-preview" aria-label={t('preview_label')}>
      <div className="pp-body" aria-hidden="true">
        <div className="pp-head">
          <div>
            <div className="pp-goal">{t('preview_goal')}</div>
            <div className="pp-by">{t('goal_by', { date: deadline })}</div>
          </div>
          <span className={`pp-status ${fixed ? 'ok' : 'behind'}`}>
            {fixed ? t('status_on_track') : t('status_behind_one', { count: 1 })}
          </span>
        </div>

        <div className="pp-progress">
          <span style={{ width: '30%' }} />
        </div>
        <div className="pp-progress-label">{t('goal_progress', { done: 18, total: 60 })}</div>

        <div className="pp-days" style={{ '--slots': SLOTS }}>
          {Array.from({ length: SLOTS }, (_, slot) => (
            <div key={slot} className={`pp-day ${slot === 1 ? 'is-today' : ''}`}>
              {slotLabel(slot)}
            </div>
          ))}
          {TASKS.map((key, i) => {
            const missed = i === 0 && !fixed
            const moved = i === 0 && fixed
            return (
              <div
                key={key}
                className={`pp-task ${missed ? 'missed' : ''} ${moved ? 'moved' : ''}`}
                style={{ '--slot': i + (fixed ? 1 : 0) }}
              >
                <span className="pp-check" />
                <span className="pp-title">{t(key)}</span>
                {missed && <span className="pp-missed">{t('missed')}</span>}
              </div>
            )
          })}
        </div>

        <div className={`pp-toast ${fixed ? 'show' : ''}`}>
          {t('plan_fixed_one', { count: 1, date: deadline })}
        </div>
      </div>

      <button type="button" className="pp-replay" onClick={() => setRun((n) => n + 1)}>
        ↺ {t('preview_replay')}
      </button>
    </figure>
  )
}
