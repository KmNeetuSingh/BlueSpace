// What each plan gets. Change the numbers through env vars, not code.
// Pro has a fair-use ceiling so one account cannot run up an unbounded AI bill.
const PLANS = {
  free: {
    id: "free",
    aiPerMonth: Number(process.env.FREE_AI_PER_MONTH) || 10,
    goals: Number(process.env.FREE_GOALS) || 1, // goal plans at a time
    autoFix: false, // moving missed tasks forward is the Pro feature
    // Daily Telegram reminders bring people back, and nudge free users to Pro
    // when they fall behind. Set FREE_REMINDERS=false to make them Pro-only.
    reminders: process.env.FREE_REMINDERS !== "false",
  },
  pro: {
    id: "pro",
    aiPerMonth: Number(process.env.PRO_AI_PER_MONTH) || 500,
    goals: Number(process.env.PRO_GOALS) || 20,
    autoFix: true,
    reminders: true,
  },
};

// Dodo product ids for the Pro plan. Create the products in the Dodo dashboard.
const PRO_PRODUCTS = {
  monthly: process.env.DODO_PRO_MONTHLY_PRODUCT_ID || "",
  yearly: process.env.DODO_PRO_YEARLY_PRODUCT_ID || "",
};

// Dodo statuses that keep Pro switched on. past_due is the grace period after a
// failed renewal: Dodo keeps access open while it retries the card.
const PAID_STATUSES = new Set(["active", "past_due"]);

const MAX_PROMPT_CHARS = 2000;

// Longest goal plan, in days from today to the target date.
const MAX_PLAN_DAYS = 366;

module.exports = { PLANS, PRO_PRODUCTS, PAID_STATUSES, MAX_PROMPT_CHARS, MAX_PLAN_DAYS };
