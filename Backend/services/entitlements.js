const supabase = require("../config/supabase");
const { PLANS, PAID_STATUSES } = require("../config/plans");

// Quotas reset on the 1st of each month (UTC).
function currentMonth(now = new Date()) {
  return {
    start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
  };
}

function isPaid(subscription) {
  return Boolean(subscription && PAID_STATUSES.has(subscription.status));
}

async function getSubscription(userId) {
  const { data, error } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function countUsageSince(userId, since) {
  const { count, error } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since.toISOString());
  if (error) throw error;
  return count || 0;
}

// Everything the app needs to show plan, usage and billing state.
async function getEntitlement(userId) {
  const subscription = await getSubscription(userId);
  const plan = isPaid(subscription) ? PLANS.pro : PLANS.free;
  const { start, end } = currentMonth();
  const used = await countUsageSince(userId, start);

  return {
    plan: plan.id,
    usage: { used, limit: plan.aiPerMonth, resetsAt: end.toISOString() },
    limits: { goals: plan.goals, autoFix: plan.autoFix },
    subscription:
      subscription && subscription.status !== "none"
        ? {
            status: subscription.status,
            currentPeriodEnd: subscription.current_period_end,
            cancelAtPeriodEnd: subscription.cancel_at_period_end,
          }
        : null,
    canManageBilling: Boolean(subscription?.dodo_customer_id),
  };
}

async function releaseAIUse(reservationId) {
  const { error } = await supabase.from("ai_usage").delete().eq("id", reservationId);
  if (error) console.error("Could not release AI usage row", reservationId, error.message);
}

// Records one AI request and then checks the month's total. Recording first
// means two requests sent at the same moment cannot both slip under the limit.
async function reserveAIUse(userId) {
  const subscription = await getSubscription(userId);
  const plan = isPaid(subscription) ? PLANS.pro : PLANS.free;
  const { start, end } = currentMonth();

  const { data: row, error } = await supabase
    .from("ai_usage")
    .insert({ user_id: userId })
    .select("id")
    .single();
  if (error) throw error;

  const used = await countUsageSince(userId, start);
  const usage = { used, limit: plan.aiPerMonth, resetsAt: end.toISOString() };

  if (used > plan.aiPerMonth) {
    await releaseAIUse(row.id);
    return { allowed: false, plan: plan.id, usage: { ...usage, used: used - 1 } };
  }
  return { allowed: true, plan: plan.id, usage, reservationId: row.id };
}

// The plan (free or pro) a user is on right now.
async function getPlan(userId) {
  return isPaid(await getSubscription(userId)) ? PLANS.pro : PLANS.free;
}

module.exports = {
  getPlan,
  getSubscription,
  getEntitlement,
  reserveAIUse,
  releaseAIUse,
  isPaid,
};
