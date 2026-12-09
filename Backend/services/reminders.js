// Daily Telegram reminders. runReminders() is safe to call as often as you
// like: each user gets at most one daily message per local day, because the
// day is claimed in the database before the message is sent.
const supabase = require("../config/supabase"); // service client: runs without a user session
const telegram = require("./telegram");
const planner = require("./planner");
const { getPlan } = require("./entitlements");
const { autoFixGoals } = require("./goalPlans");
const { localParts } = require("./localTime");
const { buildDailyMessage } = require("./reminderText");

// If the scheduler was asleep at the chosen hour, still send for a few hours
// after it, but never a "good morning" late at night.
const SEND_WINDOW_HOURS = 6;
const RUN_EVERY_MS = 5 * 60 * 1000;

function isDue(link, now = new Date()) {
  if (!link.enabled || !link.chat_id) return false;
  const { date, hour } = localParts(link.timezone, now);
  return hour >= link.remind_hour && hour < link.remind_hour + SEND_WINDOW_HOURS && link.last_reminder_on !== date;
}

// Marks today as done for this user. Only one caller can win, so two runs at
// the same moment cannot both send.
async function claimDay(userId, date) {
  const { data, error } = await supabase
    .from("telegram_links")
    .update({ last_reminder_on: date })
    .eq("user_id", userId)
    .neq("last_reminder_on", date)
    .select("user_id");
  if (error) throw error;
  return data.length > 0;
}

async function disable(userId) {
  await supabase.from("telegram_links").update({ enabled: false, updated_at: new Date().toISOString() }).eq("user_id", userId);
}

// Builds and sends one user's daily message. For Pro users, plans with missed
// tasks are fixed first, and the message says so. Returns false when there was
// nothing to send.
async function sendDaily(link, { scheduled }) {
  const { date: today, hour } = localParts(link.timezone);
  const plan = await getPlan(link.user_id);
  const fixes = plan.autoFix ? await autoFixGoals(supabase, link.user_id, today) : [];

  const weekAhead = planner.addDays(today, 8);
  const [tasks, goals, profile] = await Promise.all([
    supabase
      .from("todos")
      .select("id, title, due_date, goal_id, goal_order")
      .eq("user_id", link.user_id)
      .eq("completed", false)
      .lt("due_date", `${weekAhead}T00:00:00Z`),
    supabase.from("goals").select("id, title").eq("user_id", link.user_id),
    supabase.from("user_profiles").select("full_name").eq("id", link.user_id).maybeSingle(),
  ]);
  for (const result of [tasks, goals, profile]) if (result.error) throw result.error;

  const message = buildDailyMessage({
    lang: link.lang,
    name: profile.data?.full_name,
    hour,
    today,
    tasks: tasks.data,
    goals: goals.data,
    fixes,
    isPro: plan.id === "pro",
    appUrl: process.env.FRONTEND_URL,
    scheduled,
  });
  if (!message) return false;

  await telegram.sendMessage(link.chat_id, message.text, message.reply_markup ? { reply_markup: message.reply_markup } : {});
  return true;
}

let running = false;

async function runReminders(now = new Date()) {
  if (!telegram.isConfigured() || running) return { due: 0, sent: 0 };
  running = true;
  try {
    const { data: links, error } = await supabase.from("telegram_links").select("*").eq("enabled", true);
    if (error) throw error;

    let due = 0;
    let sent = 0;
    for (const link of links) {
      if (!isDue(link, now)) continue;
      due++;
      const { date } = localParts(link.timezone, now);
      if (!(await claimDay(link.user_id, date))) continue;

      try {
        const plan = await getPlan(link.user_id);
        if (!plan.reminders) continue;
        if (await sendDaily(link, { scheduled: true })) sent++;
      } catch (err) {
        console.error(`Reminder for ${link.user_id} failed:`, err.message);
        if (telegram.isBlocked(err)) {
          await disable(link.user_id);
        } else {
          // Give the day back so the next run tries again.
          await supabase.from("telegram_links").update({ last_reminder_on: link.last_reminder_on }).eq("user_id", link.user_id);
        }
      }
    }
    return { due, sent };
  } finally {
    running = false;
  }
}

// Called once when the server starts. The timer only helps while the server is
// awake; an outside scheduler calling POST /telegram/cron covers the rest.
function start() {
  if (!telegram.isConfigured()) return;
  if (process.env.BACKEND_URL) {
    telegram
      .registerWebhook(process.env.BACKEND_URL)
      .then(() => console.log("Telegram webhook registered"))
      .catch((err) => console.error("Telegram webhook registration failed:", err.message));
  } else {
    console.warn("BACKEND_URL is not set: the Telegram bot will not receive messages");
  }
  const timer = setInterval(() => {
    runReminders().catch((err) => console.error("Reminder run failed:", err.message));
  }, RUN_EVERY_MS);
  timer.unref();
}

module.exports = { isDue, runReminders, sendDaily, disable, start };
