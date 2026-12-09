import { dateOnly, daysBetween } from './dates'

// How a goal plan is going, worked out from its tasks so it updates the moment
// a task is ticked off.
//
// status: 'completed' | 'past_target' | 'behind' (tasks missed) |
//         'tight' (no misses, but the days left need clearly more time a day
//         than planned) | 'on_track'
export function goalProgress(goal, allTasks, today) {
  const tasks = allTasks
    .filter((t) => t.goal_id === goal.id)
    .sort((a, b) => (a.goal_order ?? 0) - (b.goal_order ?? 0))
  const open = tasks.filter((t) => !t.completed)
  const total = tasks.length
  const done = total - open.length
  const overdue = open.filter((t) => t.due_date && dateOnly(t.due_date) < today).length
  const daysLeft = daysBetween(today, goal.target_date)

  const minutesOf = (t) => t.estimated_minutes || goal.minutes_per_day
  const totalMinutes = tasks.reduce((sum, t) => sum + minutesOf(t), 0)
  const remainingMinutes = open.reduce((sum, t) => sum + minutesOf(t), 0)
  const plannedPerDay = totalMinutes / Math.max(1, daysBetween(goal.start_date, goal.target_date))
  const neededPerDay = daysLeft > 0 ? remainingMinutes / daysLeft : Infinity
  const pace = plannedPerDay > 0 ? neededPerDay / plannedPerDay : 1
  // In the user's own terms: "about 90 min a day now, instead of 60".
  const neededMinutes = Math.round((goal.minutes_per_day * pace) / 5) * 5

  let status = 'on_track'
  if (total > 0 && open.length === 0) status = 'completed'
  else if (daysLeft < 1) status = 'past_target'
  else if (overdue > 0) status = 'behind'
  else if (pace > 1.25) status = 'tight'

  return {
    total,
    done,
    open: open.length,
    overdue,
    daysLeft,
    status,
    neededMinutes,
    percent: total ? Math.round((done / total) * 100) : 0,
    next: open[0] || null,
  }
}
