import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { createGoal, deleteGoal, dismissFix, rescheduleGoal } from '../store/goalsSlice'
import { openUpgrade } from '../store/billingSlice'
import { goalProgress } from '../utils/goalProgress'
import { addDays, dateOnly, formatDay, localToday } from '../utils/dates'

const MINUTE_OPTIONS = [30, 45, 60, 90, 120, 180, 240]
const EXAMPLE_KEYS = ['goal_example_1', 'goal_example_2', 'goal_example_3']
const MAX_PLAN_DAYS = 366

export default function GoalPlanner() {
  const { t, i18n } = useTranslation()
  const dispatch = useDispatch()
  const { items: goals, status, fixingId, lastFix, error } = useSelector((s) => s.goals)
  const tasks = useSelector((s) => s.tasks.items)
  const tasksLoaded = useSelector((s) => s.tasks.status === 'succeeded')
  const { plan, limits } = useSelector((s) => s.billing)
  const [formOpen, setFormOpen] = useState(false)
  const autoFixTried = useRef(new Set())
  const today = localToday()

  // Pro: a plan that fell behind is fixed as soon as the app opens.
  useEffect(() => {
    if (plan !== 'pro' || !tasksLoaded || status !== 'succeeded') return
    for (const goal of goals) {
      if (autoFixTried.current.has(goal.id)) continue
      if (goalProgress(goal, tasks, today).status === 'behind') {
        autoFixTried.current.add(goal.id)
        dispatch(rescheduleGoal({ id: goal.id, auto: true }))
      }
    }
  }, [plan, tasksLoaded, status, goals, tasks, today, dispatch])

  const atLimit = limits && goals.length >= limits.goals
  const showForm = formOpen || (status === 'succeeded' && goals.length === 0)

  function onNewGoal() {
    if (atLimit && plan === 'free') dispatch(openUpgrade('GOAL_LIMIT'))
    else setFormOpen(true)
  }

  return (
    <section className="goal-planner" aria-label={t('goals_title')}>
      {lastFix && (
        <div className="checkout-banner success" role="status">
          <span>
            {t(lastFix.auto ? 'plan_fixed_auto' : 'plan_fixed', {
              count: lastFix.missed,
              title: lastFix.title,
              date: formatDay(lastFix.targetDate, i18n.language),
            })}
          </span>
          <button className="btn ghost" onClick={() => dispatch(dismissFix())} aria-label={t('close')}>✕</button>
        </div>
      )}
      {error && <p className="form-error">{error}</p>}

      {goals.map((goal) => (
        <GoalCard
          key={goal.id}
          goal={goal}
          progress={goalProgress(goal, tasks, today)}
          today={today}
          isPro={plan === 'pro'}
          fixing={fixingId === goal.id}
        />
      ))}

      {showForm ? (
        <GoalForm onClose={goals.length > 0 ? () => setFormOpen(false) : null} />
      ) : (
        <button className="btn ghost new-goal-btn" onClick={onNewGoal}>
          🎯 {t('new_goal')}{atLimit && plan === 'free' ? ' ⭐' : ''}
        </button>
      )}
    </section>
  )
}

function GoalCard({ goal, progress: p, today, isPro, fixing }) {
  const { t, i18n } = useTranslation()
  const day = (iso) => formatDay(iso, i18n.language)
  const dispatch = useDispatch()

  const statusText = {
    on_track: t('status_on_track'),
    tight: t('status_tight', { minutes: p.neededMinutes, planned: goal.minutes_per_day }),
    behind: t('status_behind', { count: p.overdue }),
    past_target: t('status_past_target', { count: p.open }),
    completed: t('status_completed'),
  }[p.status]

  function dueLabel(task) {
    const due = dateOnly(task.due_date)
    if (due < today) return t('overdue_since', { date: day(due) })
    if (due === today) return t('due_today')
    if (due === addDays(today, 1)) return t('due_tomorrow')
    return t('due_on', { date: day(due) })
  }

  function remove() {
    if (window.confirm(t('confirm_delete_goal'))) dispatch(deleteGoal(goal.id))
  }

  return (
    <div className={`goal-card status-${p.status}`}>
      <div className="space-between" style={{ alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div className="goal-title">🎯 {goal.title}</div>
          <div className="goal-meta">
            {t('goal_by', { date: day(goal.target_date) })}
            {p.daysLeft > 0 && <> · {t('days_left', { count: p.daysLeft })}</>}
          </div>
        </div>
        <button className="btn ghost small" onClick={remove}>{t('delete')}</button>
      </div>

      <div className="usage-bar" aria-hidden>
        <span style={{ width: `${p.percent}%` }} />
      </div>
      <div className="space-between goal-meta">
        <span>{t('goal_progress', { done: p.done, total: p.total })}</span>
        <span className={`goal-status ${p.status}`}>{statusText}</span>
      </div>

      {p.next && p.status !== 'completed' && (
        <div className="goal-next">
          {t('next_up')}: <strong>{p.next.title}</strong> <span className="goal-meta">· {dueLabel(p.next)}</span>
        </div>
      )}

      {p.status === 'behind' && (
        <button
          className="btn primary"
          disabled={fixing}
          onClick={() => dispatch(rescheduleGoal({ id: goal.id }))}
        >
          {fixing ? t('fixing_plan') : `${t('fix_my_plan')}${isPro ? '' : ' ⭐'}`}
        </button>
      )}
    </div>
  )
}

function GoalForm({ onClose }) {
  const { t } = useTranslation()
  const dispatch = useDispatch()
  const { creating, createError } = useSelector((s) => s.goals)
  const today = localToday()
  const [goal, setGoal] = useState('')
  const [targetDate, setTargetDate] = useState(addDays(today, 30))
  const [minutes, setMinutes] = useState(60)

  async function submit(e) {
    e.preventDefault()
    if (goal.trim().length < 3 || creating) return
    const result = await dispatch(createGoal({ goal: goal.trim(), targetDate, minutesPerDay: minutes }))
    if (createGoal.fulfilled.match(result)) {
      setGoal('')
      onClose?.()
    }
  }

  const minutesLabel = (m) =>
    m < 60 ? t('minutes_option', { count: m }) : t('hours_option', { count: m / 60 })

  return (
    <form className="goal-form" onSubmit={submit}>
      <div className="space-between" style={{ alignItems: 'flex-start' }}>
        <div>
          <h2>{t('goal_form_title')}</h2>
          <p className="goal-meta">{t('goal_form_subtitle')}</p>
        </div>
        {onClose && (
          <button type="button" className="btn ghost small" onClick={onClose} aria-label={t('close')}>✕</button>
        )}
      </div>

      <label className="field">
        <span>{t('goal_label')}</span>
        <textarea
          className="textarea"
          rows={2}
          maxLength={300}
          placeholder={t('goal_placeholder')}
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
        />
      </label>
      <div className="example-chips">
        {EXAMPLE_KEYS.map((key) => (
          <button type="button" key={key} className="chip" onClick={() => setGoal(t(key))}>
            {t(key)}
          </button>
        ))}
      </div>

      <div className="row goal-form-row">
        <label className="field">
          <span>{t('target_date_label')}</span>
          <input
            type="date"
            className="input"
            min={addDays(today, 1)}
            max={addDays(today, MAX_PLAN_DAYS)}
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>{t('minutes_label')}</span>
          <select className="select" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {MINUTE_OPTIONS.map((m) => (
              <option key={m} value={m}>{minutesLabel(m)}</option>
            ))}
          </select>
        </label>
      </div>

      {createError && <p className="form-error">{createError}</p>}
      <button type="submit" className="btn primary" disabled={creating || goal.trim().length < 3}>
        {creating ? t('making_plan') : t('make_plan')}
      </button>
    </form>
  )
}
