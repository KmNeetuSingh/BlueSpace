// Goal plans: turn a goal into dated tasks, and move missed tasks forward.
// Goals and todos go through req.supabase (the caller's own client, so RLS
// applies); AI usage goes through entitlements, which uses the service key.
const gemini = require("../services/gemini");
const planner = require("../services/planner");
const { getPlan, reserveAIUse, releaseAIUse } = require("../services/entitlements");
const { MAX_PLAN_DAYS } = require("../config/plans");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const userIdOf = (req) => req.user.auth_user_id || req.user.id;
const dateOf = (timestamp) => (timestamp || "").slice(0, 10);

// The browser sends its local date, because "today" depends on the user's time
// zone. Anything more than a day away from the server's date is ignored.
function resolveToday(value) {
  const serverToday = planner.todayUTC();
  return planner.parseISODate(value) && Math.abs(planner.daysBetween(serverToday, value)) <= 1
    ? value
    : serverToday;
}

async function findGoal(req, id) {
  if (!UUID_RE.test(id || "")) return null;
  const { data, error } = await req.supabase
    .from("goals")
    .select("*")
    .eq("id", id)
    .eq("user_id", userIdOf(req))
    .maybeSingle();
  if (error) throw error;
  return data;
}

// @route GET /goals
exports.listGoals = async (req, res) => {
  try {
    const { data, error } = await req.supabase
      .from("goals")
      .select("*")
      .eq("user_id", userIdOf(req))
      .order("created_at", { ascending: true });
    if (error) throw error;
    res.json({ goals: data });
  } catch (err) {
    console.error("List goals error:", err.message);
    res.status(500).json({ error: "Could not load your goals" });
  }
};

// @route POST /goals  body: { goal, targetDate, minutesPerDay, today }
exports.createGoal = async (req, res) => {
  const body = req.body || {};
  const title = typeof body.goal === "string" ? body.goal.replace(/\s+/g, " ").trim() : "";
  if (title.length < 3 || title.length > 300) {
    return res.status(400).json({ error: "Describe your goal in 3 to 300 characters." });
  }

  const today = resolveToday(body.today);
  const targetDate = body.targetDate;
  if (!planner.parseISODate(targetDate)) {
    return res.status(400).json({ error: "Pick a valid target date." });
  }
  const days = planner.daysBetween(today, targetDate);
  if (days < 1) {
    return res.status(400).json({ error: "The target date must be after today." });
  }
  if (days > MAX_PLAN_DAYS) {
    return res.status(400).json({ error: `Plans can run for up to ${MAX_PLAN_DAYS} days.` });
  }
  const minutesPerDay = planner.clampInt(body.minutesPerDay, 15, 600, 60);

  if (!gemini.isConfigured()) {
    return res.status(500).json({ error: "AI service not configured. Please contact administrator." });
  }

  const userId = userIdOf(req);
  let reservation;
  try {
    const plan = await getPlan(userId);
    const { count, error } = await req.supabase
      .from("goals")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    if (error) throw error;

    // Checked before using any AI quota.
    if (count >= plan.goals) {
      return plan.id === "free"
        ? res.status(402).json({
            code: "GOAL_LIMIT",
            error: `The free plan includes ${plan.goals} goal plan at a time.`,
          })
        : res.status(409).json({ error: `You can have up to ${plan.goals} goal plans.` });
    }

    reservation = await reserveAIUse(userId);
  } catch (err) {
    console.error("Goal limit check failed:", err.message);
    return res.status(500).json({ error: "Could not check your plan limits" });
  }

  if (!reservation.allowed) {
    return res.status(402).json({
      code: "QUOTA_EXCEEDED",
      error: `You have used all ${reservation.usage.limit} AI suggestions for this month.`,
      plan: reservation.plan,
      usage: reservation.usage,
    });
  }

  const fail = async (status, message, err) => {
    if (err) console.error(message, err.message || err);
    await releaseAIUse(reservation.reservationId);
    return res.status(status).json({ error: message });
  };

  let tasks;
  try {
    const prompt = planner.buildPlanPrompt({
      goal: title,
      today,
      targetDate,
      days,
      minutesPerDay,
      lang: req.headers["x-lang"],
      size: planner.planSize(days),
    });
    tasks = planner.parsePlan(await gemini.generateJSON(prompt), minutesPerDay);
  } catch (err) {
    return fail(502, "Could not make a plan right now. Please try again.", err);
  }
  if (tasks.length < 3) {
    return fail(502, "Could not make a plan right now. Please try again.");
  }

  const { data: goal, error: goalError } = await req.supabase
    .from("goals")
    .insert({
      user_id: userId,
      title,
      start_date: today,
      target_date: targetDate,
      minutes_per_day: minutesPerDay,
    })
    .select("*")
    .single();
  if (goalError) return fail(500, "Could not save your goal", goalError);

  const dueDates = planner.spreadDueDates(tasks.map((t) => t.minutes), today, targetDate);
  const { data: taskRows, error: taskError } = await req.supabase
    .from("todos")
    .insert(
      tasks.map((task, i) => ({
        user_id: userId,
        goal_id: goal.id,
        goal_order: i + 1,
        title: task.title,
        notes: task.steps.join(", ") || null,
        estimated_minutes: task.minutes,
        due_date: dueDates[i],
        priority: "medium",
        completed: false,
      }))
    )
    .select("*");
  if (taskError) {
    await req.supabase.from("goals").delete().eq("id", goal.id).eq("user_id", userId);
    return fail(500, "Could not save your plan", taskError);
  }

  res.status(201).json({ goal, tasks: taskRows, usage: reservation.usage });
};

// @route POST /goals/:id/reschedule  body: { today }
// Spreads every unfinished task from today to the target date again, so missed
// work is shared out over the days left instead of piling up as overdue.
exports.rescheduleGoal = async (req, res) => {
  try {
    const goal = await findGoal(req, req.params.id);
    if (!goal) return res.status(404).json({ error: "Goal not found" });

    const userId = userIdOf(req);
    const plan = await getPlan(userId);
    if (!plan.autoFix) {
      return res.status(402).json({ code: "PRO_REQUIRED", error: "Fixing a plan is a Pro feature." });
    }

    const today = resolveToday(req.body?.today);
    if (planner.daysBetween(today, goal.target_date) < 1) {
      return res.status(409).json({
        code: "TARGET_PASSED",
        error: "The target date has passed. Delete this plan or make a new one.",
      });
    }

    const { data: open, error } = await req.supabase
      .from("todos")
      .select("*")
      .eq("goal_id", goal.id)
      .eq("user_id", userId)
      .eq("completed", false)
      .order("goal_order", { ascending: true });
    if (error) throw error;

    const missed = open.filter((t) => t.due_date && dateOf(t.due_date) < today).length;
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
        req.supabase
          .from("todos")
          .update({ due_date: due })
          .eq("id", task.id)
          .eq("user_id", userId)
          .select("*")
          .single()
      )
    );
    const failed = results.find((r) => r.error);
    if (failed) throw failed.error; // running it again finishes the job

    const rescheduledAt = new Date().toISOString();
    await req.supabase
      .from("goals")
      .update({ last_rescheduled_at: rescheduledAt })
      .eq("id", goal.id)
      .eq("user_id", userId);

    res.json({
      goal: { ...goal, last_rescheduled_at: rescheduledAt },
      tasks: results.map((r) => r.data),
      missed,
      moved: changes.length,
    });
  } catch (err) {
    console.error("Reschedule error:", err.message);
    res.status(500).json({ error: "Could not fix the plan. Please try again." });
  }
};

// @route DELETE /goals/:id  (its tasks go with it)
exports.deleteGoal = async (req, res) => {
  if (!UUID_RE.test(req.params.id || "")) return res.status(404).json({ error: "Goal not found" });
  try {
    const { data, error } = await req.supabase
      .from("goals")
      .delete()
      .eq("id", req.params.id)
      .eq("user_id", userIdOf(req))
      .select("id");
    if (error) throw error;
    if (!data.length) return res.status(404).json({ error: "Goal not found" });
    res.json({ deleted: req.params.id });
  } catch (err) {
    console.error("Delete goal error:", err.message);
    res.status(500).json({ error: "Could not delete the goal" });
  }
};
