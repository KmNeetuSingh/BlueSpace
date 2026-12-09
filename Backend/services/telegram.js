// The Telegram Bot API over plain HTTPS. Create the bot with @BotFather and
// put its token in TELEGRAM_BOT_TOKEN.
const crypto = require("crypto");

const API_BASE = "https://api.telegram.org";
const token = () => process.env.TELEGRAM_BOT_TOKEN || "";
const isConfigured = () => Boolean(token());

async function call(method, body = {}) {
  if (!isConfigured()) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  // The token is part of the URL, so never log the URL itself.
  const res = await fetch(`${API_BASE}/bot${token()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.ok) {
    const err = new Error(`Telegram ${method} failed: ${json.description || res.status}`);
    err.code = json.error_code || res.status;
    throw err;
  }
  return json.result;
}

let botUsername = null;
async function getBotUsername() {
  if (!botUsername) botUsername = (await call("getMe")).username;
  return botUsername;
}

// Telegram sends this back in a header on every webhook call, proving the call
// came from Telegram. It is derived from the token: one less setting to manage.
const webhookSecret = () =>
  crypto.createHmac("sha256", token()).update("bluespace-telegram-webhook").digest("hex");

function verifyWebhookSecret(value) {
  if (!isConfigured() || typeof value !== "string") return false;
  const given = Buffer.from(value);
  const expected = Buffer.from(webhookSecret());
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

const sendMessage = (chatId, text, extra = {}) =>
  call("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra });

const answerCallbackQuery = (id, text) =>
  call("answerCallbackQuery", text ? { callback_query_id: id, text } : { callback_query_id: id });

const editReplyMarkup = (chatId, messageId, replyMarkup) =>
  call("editMessageReplyMarkup", { chat_id: chatId, message_id: messageId, reply_markup: replyMarkup });

async function registerWebhook(publicUrl) {
  await call("setWebhook", {
    url: `${publicUrl.replace(/\/$/, "")}/telegram/webhook`,
    secret_token: webhookSecret(),
    allowed_updates: ["message", "callback_query"],
  });
  await call("setMyCommands", {
    commands: [
      { command: "today", description: "Today's tasks" },
      { command: "stop", description: "Turn off daily reminders" },
    ],
  });
}

// 403 means the user blocked the bot or deleted the chat: stop messaging them.
const isBlocked = (err) => err?.code === 403;

module.exports = {
  isConfigured,
  getBotUsername,
  verifyWebhookSecret,
  webhookSecret,
  sendMessage,
  answerCallbackQuery,
  editReplyMarkup,
  registerWebhook,
  isBlocked,
};
