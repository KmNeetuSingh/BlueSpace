const supabase = require("../config/supabase");
const dodo = require("../services/dodo");
const { getEntitlement, getSubscription, isPaid } = require("../services/entitlements");
const { PLANS, PRO_PRODUCTS, PAID_STATUSES } = require("../config/plans");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const frontendUrl = () => (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");
const userIdOf = (req) => req.user.auth_user_id || req.user.id;

// @route GET /billing/plans  (public: the landing page shows these limits)
exports.getPlans = (req, res) => {
  res.json({
    free: { aiPerMonth: PLANS.free.aiPerMonth, goals: PLANS.free.goals },
    pro: { aiPerMonth: PLANS.pro.aiPerMonth, goals: PLANS.pro.goals },
    offers: { monthly: Boolean(PRO_PRODUCTS.monthly), yearly: Boolean(PRO_PRODUCTS.yearly) },
  });
};

// @route GET /billing/status
exports.getStatus = async (req, res) => {
  try {
    const entitlement = await getEntitlement(userIdOf(req));
    res.json({
      ...entitlement,
      offers: { monthly: Boolean(PRO_PRODUCTS.monthly), yearly: Boolean(PRO_PRODUCTS.yearly) },
    });
  } catch (err) {
    console.error("Billing status error:", err.message);
    res.status(500).json({ error: "Could not load your plan" });
  }
};

// @route POST /billing/checkout  body: { interval: "monthly" | "yearly" }
exports.createCheckout = async (req, res) => {
  const interval = req.body?.interval === "yearly" ? "yearly" : "monthly";
  const productId = PRO_PRODUCTS[interval];
  if (!productId || !process.env.DODO_PAYMENTS_API_KEY) {
    return res.status(503).json({ error: "Payments are not set up yet." });
  }

  try {
    const userId = userIdOf(req);
    const email = (req.user.email || "").trim().toLowerCase();
    if (!email) return res.status(400).json({ error: "Your account has no email address." });

    const subscription = await getSubscription(userId);
    if (isPaid(subscription)) {
      return res.status(409).json({ error: "You already have Pro.", code: "ALREADY_PRO" });
    }

    // Remember the email so the webhook can still match the payment to this
    // user if the checkout metadata does not come back with it.
    const { error: saveError } = await supabase
      .from("subscriptions")
      .upsert({ user_id: userId, billing_email: email, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (saveError) throw saveError;

    const session = await dodo.createCheckout({
      productId,
      user: {
        id: userId,
        email,
        name: req.user.full_name,
        customerId: subscription?.dodo_customer_id,
      },
      returnUrl: `${frontendUrl()}/?checkout=success`,
    });

    if (!session.checkout_url) throw new Error("Dodo returned no checkout_url");
    res.json({ url: session.checkout_url });
  } catch (err) {
    console.error("Checkout error:", err.message, err.details || "");
    res.status(502).json({ error: "Could not start checkout. Please try again." });
  }
};

// @route POST /billing/portal
exports.createPortal = async (req, res) => {
  try {
    const subscription = await getSubscription(userIdOf(req));
    if (!subscription?.dodo_customer_id) {
      return res.status(404).json({ error: "No billing account yet." });
    }
    const { link } = await dodo.createPortalSession(subscription.dodo_customer_id, `${frontendUrl()}/`);
    res.json({ url: link });
  } catch (err) {
    console.error("Portal error:", err.message, err.details || "");
    res.status(502).json({ error: "Could not open billing. Please try again." });
  }
};

async function findUserId(sub) {
  const fromMetadata = sub.metadata?.user_id;
  if (typeof fromMetadata === "string" && UUID_RE.test(fromMetadata)) return fromMetadata;

  const lookups = [
    ["dodo_subscription_id", sub.subscription_id],
    ["dodo_customer_id", sub.customer?.customer_id],
    ["billing_email", sub.customer?.email?.trim().toLowerCase()],
  ];
  for (const [column, value] of lookups) {
    if (!value) continue;
    const { data, error } = await supabase
      .from("subscriptions")
      .select("user_id")
      .eq(column, value)
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (data) return data.user_id;
  }
  return null;
}

// @route POST /billing/webhook  (called by Dodo, raw body, no login)
exports.handleWebhook = async (req, res) => {
  let valid;
  try {
    valid = dodo.verifyWebhook(req.body, req.headers);
  } catch (err) {
    console.error("Webhook not configured:", err.message);
    return res.status(500).json({ error: "Webhook not configured" });
  }
  if (!valid) return res.status(401).json({ error: "Invalid signature" });

  let event;
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).json({ error: "Invalid JSON" });
  }

  const sub = event.data;
  const isSubscriptionEvent =
    typeof event.type === "string" &&
    event.type.startsWith("subscription.") &&
    sub?.payload_type === "Subscription" &&
    sub.subscription_id &&
    sub.status;
  if (!isSubscriptionEvent) return res.json({ received: true });

  try {
    const userId = await findUserId(sub);
    if (!userId) {
      // Retrying will not help, so acknowledge it; the log is what needs attention.
      console.error(`Webhook ${event.type}: no user found for subscription ${sub.subscription_id}`);
      return res.json({ received: true, matched: false });
    }

    const eventAt = new Date(event.timestamp || Date.now());
    const { data: existing, error: readError } = await supabase
      .from("subscriptions")
      .select("status, dodo_subscription_id, last_event_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (readError) throw readError;

    // Webhooks can arrive out of order: never let an older event overwrite a newer one.
    if (existing?.last_event_at && new Date(existing.last_event_at) > eventAt) {
      return res.json({ received: true, stale: true });
    }
    // A late "expired" from an old subscription must not switch off a newer paid one.
    if (
      existing?.dodo_subscription_id &&
      existing.dodo_subscription_id !== sub.subscription_id &&
      PAID_STATUSES.has(existing.status) &&
      !PAID_STATUSES.has(sub.status)
    ) {
      return res.json({ received: true, stale: true });
    }

    const row = {
      user_id: userId,
      status: sub.status,
      dodo_subscription_id: sub.subscription_id,
      cancel_at_period_end: Boolean(sub.cancel_at_next_billing_date),
      last_event_at: eventAt.toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (sub.customer?.customer_id) row.dodo_customer_id = sub.customer.customer_id;
    if (sub.product_id) row.product_id = sub.product_id;
    if (sub.next_billing_date) row.current_period_end = sub.next_billing_date;

    const { error: writeError } = await supabase.from("subscriptions").upsert(row, { onConflict: "user_id" });
    if (writeError) throw writeError;

    console.log(`Webhook ${event.type}: user ${userId} is now ${sub.status}`);
    res.json({ received: true });
  } catch (err) {
    // A 500 makes Dodo retry, which is what we want for a database hiccup.
    console.error("Webhook processing error:", err.message);
    res.status(500).json({ error: "Webhook processing failed" });
  }
};
