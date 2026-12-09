// Moving a goal plan's unfinished tasks forward. Shared by the "Fix my plan"
// button (run as the user) and the morning Telegram reminder (run by the server).
const planner = require("./planner");

const dateOf = (timestamp) => (timestamp || "").slice(0, 10);

// Spreads every unfinished task of one goal again from today to its target
// date, so missed work is shared out over the days left. db is a Supabase
// client; every query also filters on userId.
async function rescheduleGoal(db, goal, userId, today, { onlyIfMissed = false } = {}) {
  const { data: open, error } = await db
    .from("todos")
    .select("*")
    .eq("goal_id", goal.id)
    .eq("user_id", userId)
    .eq("completed", false)
    .order("goal_order", { ascending: true });
  if (error) throw error;

  const missed = open.filter((t) => t.due_date && dateOf(t.due_date) < today).length;
  if (onlyIfMissed && missed === 0) return { tasks: [], missed: 0, moved: 0, rescheduledAt: null };

  const newDates = planner.spreadDueDates(
    open.map((t) => t.estimated_minutes || goal.minutes_per_day),
    today,
    goal.target_date
  );
  const changes = open
    .map((task, i) => ({ task, due: newDates[i] }))
    .filter(({ task, due }) => dateOf(task.due_date) !== due);

  const results = await Promise.all(
    changes.map(({ task, due }) =>
      db.from("todos").update({ due_date: due }).eq("id", task.id).eq("user_id", userId).select("*").single()
    )
  );
  const failed = results.find((r) => r.error);
  if (failed) throw failed.error; // running it again finishes the job

  const rescheduledAt = new Date().toISOString();
  await db.from("goals").update({ last_rescheduled_at: rescheduledAt }).eq("id", goal.id).eq("user_id", userId);

  return { tasks: results.map((r) => r.data), missed, moved: changes.length, rescheduledAt };
}

// Fixes every goal of a user that has missed tasks and a target date still
// ahead. Returns one entry per goal that was fixed.
async function autoFixGoals(db, userId, today) {
  const { data: goals, error } = await db.from("goals").select("*").eq("user_id", userId);
  if (error) throw error;

  const fixes = [];
  for (const goal of goals) {
    if (planner.daysBetween(today, goal.target_date) < 1) continue;
    const result = await rescheduleGoal(db, goal, userId, today, { onlyIfMissed: true });
    if (result.missed > 0) fixes.push({ goal: goal.title, missed: result.missed, targetDate: goal.target_date });
  }
  return fixes;
}

module.exports = { rescheduleGoal, autoFixGoals };
