// Dodo Payments over plain HTTPS: hosted checkout, customer portal and webhook
// verification. Dodo is the merchant of record, so it collects and files sales
// tax / VAT / GST in each buyer's country and pays out to an Indian bank account.
const crypto = require("crypto");

const BASE_URL =
  process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
    ? "https://live.dodopayments.com"
    : "https://test.dodopayments.com";

const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;

async function dodoRequest(method, path, body) {
  const apiKey = process.env.DODO_PAYMENTS_API_KEY;
  if (!apiKey) throw new Error("DODO_PAYMENTS_API_KEY is not set");

  const res = await fetch(BASE_URL + path, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }

  if (!res.ok) {
    const err = new Error(`Dodo ${method} ${path} failed with ${res.status}`);
    err.status = res.status;
    err.details = json;
    throw err;
  }
  return json;
}

// Returns { session_id, checkout_url }. The user pays on Dodo's page, then lands on returnUrl.
function createCheckout({ productId, user, returnUrl }) {
  return dodoRequest("POST", "/checkouts", {
    product_cart: [{ product_id: productId, quantity: 1 }],
    // Reuse the Dodo customer if this user has paid before, so their history stays in one place.
    customer: user.customerId
      ? { customer_id: user.customerId }
      : { email: user.email, name: user.name || user.email },
    return_url: returnUrl,
    metadata: { user_id: user.id },
  });
}

// Returns { link }: a page where the customer can cancel, switch plan or change card. Valid 24 hours.
function createPortalSession(customerId, returnUrl) {
  const query = new URLSearchParams({ return_url: returnUrl });
  return dodoRequest(
    "POST",
    `/customers/${encodeURIComponent(customerId)}/customer-portal/session?${query}`
  );
}

// Standard Webhooks signature check. rawBody must be the exact bytes Dodo sent.
function verifyWebhook(rawBody, headers, secret = process.env.DODO_PAYMENTS_WEBHOOK_KEY) {
  if (!secret) throw new Error("DODO_PAYMENTS_WEBHOOK_KEY is not set");

  const id = headers["webhook-id"];
  const timestamp = headers["webhook-timestamp"];
  const signatures = headers["webhook-signature"];
  if (!id || !timestamp || !signatures || !Buffer.isBuffer(rawBody)) return false;

  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt) || Math.abs(Date.now() / 1000 - sentAt) > WEBHOOK_TOLERANCE_SECONDS) {
    return false;
  }

  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  const expected = crypto
    .createHmac("sha256", key)
    .update(`${id}.${timestamp}.`)
    .update(rawBody)
    .digest();

  // The header can hold several space-separated "v1,<base64>" entries while a secret is being rotated.
  return signatures.split(" ").some((entry) => {
    const [version, signature] = entry.split(",");
    if (version !== "v1" || !signature) return false;
    const given = Buffer.from(signature, "base64");
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}

module.exports = { createCheckout, createPortalSession, verifyWebhook };
