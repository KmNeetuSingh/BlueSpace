// Linking Telegram to an account, reminder settings, and the bot itself.
// telegram_links is written with the service client: the webhook has no user
// session, and users may only read their own row.
const crypto = require("crypto");
const supabase = require("../config/supabase");
const telegram = require("../services/telegram");
const reminders = require("../services/reminders");
const { getPlan } = require("../services/entitlements");
const { isValidTimeZone } = require("../services/localTime");
const { t, langOf } = require("../services/reminderText");

const LINK_CODE_MINUTES = 15;
const TEST_COOLDOWN_MS = 30 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const userIdOf = (req) => req.user.auth_user_id || req.user.id;
const hourLabel = (hour) => `${String(hour).padStart(2, "0")}:00`;
const lastTest = new Map();

function readHour(value) {
  const hour = Number(value);
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : null;
}

async function findLink(column, value) {
  const { data, error } = await supabase.from("telegram_links").select("*").eq(column, value).maybeSingle();
  if (error) throw error;
  return data;
}

function publicStatus(link) {
  return {
    configured: true,
    linked: Boolean(link?.chat_id),
    enabled: Boolean(link?.chat_id && link.enabled),
    hour: link?.remind_hour ?? 7,
    timezone: link?.timezone ?? null,
    lang: link?.lang ?? null,
  };
}

// @route GET /telegram/status
exports.getStatus = async (req, res) => {
  if (!telegram.isConfigured()) return res.json({ configured: false });
  try {
    res.json(publicStatus(await findLink("user_id", userIdOf(req))));
  } catch (err) {
    console.error("Telegram status error:", err.message);
    res.status(500).json({ error: "Could not load reminder settings" });
  }
};

// @route POST /telegram/link  body: { timezone, lang, hour }
// Returns a t.me link carrying a one-time code. Pressing Start in Telegram
// sends the code back to the webhook, which links the chat to this account.
exports.createLink = async (req, res) => {
  if (!telegram.isConfigured()) return res.status(503).json({ error: "Telegram reminders are not set up yet." });
  const { timezone, lang } = req.body || {};
  const hour = req.body?.hour === undefined ? 7 : readHour(req.body.hour);
  if (!isValidTimeZone(timezone)) return res.status(400).json({ error: "Unknown time zone." });
  if (hour === null) return res.status(400).json({ error: "Pick an hour from 0 to 23." });

  try {
    const code = crypto.randomBytes(16).toString("base64url");
    const now = Date.now();
    const { error } = await supabase.from("telegram_links").upsert(
      {
        user_id: userIdOf(req),
        link_code: code,
        link_code_expires_at: new Date(now + LINK_CODE_MINUTES * 60 * 1000).toISOString(),
        timezone,
        lang: langOf(lang),
        remind_hour: hour,
        updated_at: new Date(now).toISOString(),
      },
      { onConflict: "user_id" }
    );
    if (error) throw error;
    const username = await telegram.getBotUsername();
    res.json({ url: `https://t.me/${username}?start=${code}` });
  } catch (err) {
    console.error("Telegram link error:", err.message);
    res.status(502).json({ error: "Could not reach Telegram. Please try again." });
  }
};

// @route PUT /telegram/settings  body: any of { hour, timezone, lang, enabled }
exports.updateSettings = async (req, res) => {
  const body = req.body || {};
  const changes = { updated_at: new Date().toISOString() };
  if (body.hour !== undefined) {
    const hour = readHour(body.hour);
    if (hour === null) return res.status(400).json({ error: "Pick an hour from 0 to 23." });
    changes.remind_hour = hour;
  }
  if (body.timezone !== undefined) {
    if (!isValidTimeZone(body.timezone)) return res.status(400).json({ error: "Unknown time zone." });
    changes.timezone = body.timezone;
  }
  if (body.lang !== undefined) changes.lang = langOf(body.lang);
  if (body.enabled !== undefined) changes.enabled = Boolean(body.enabled);

  try {
    const { data, error } = await supabase
      .from("telegram_links")
      .update(changes)
      .eq("user_id", userIdOf(req))
      .select("*")
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: "Connect Telegram first." });
    res.json(publicStatus(data));
  } catch (err) {
    console.error("Telegram settings error:", err.message);
    res.status(500).json({ error: "Could not save reminder settings" });
  }
};

// @route POST /telegram/test  (sends today's message now)
exports.sendNow = async (req, res) => {
  const userId = userIdOf(req);
  if (Date.now() - (lastTest.get(userId) || 0) < TEST_COOLDOWN_MS) {
    return res.status(429).json({ error: "Please wait a few seconds before sending again." });
  }
  try {
    const link = await findLink("user_id", userId);
    if (!link?.chat_id) return res.status(404).json({ error: "Connect Telegram first." });
    lastTest.set(userId, Date.now());
    await reminders.sendDaily(link, { scheduled: false });
    res.json({ sent: true });
  } catch (err) {
    if (telegram.isBlocked(err)) {
      await reminders.disable(userId);
      return res.status(409).json({ error: "The bot is blocked in Telegram. Unblock it, then connect again." });
    }
    console.error("Telegram send error:", err.message);
    res.status(502).json({ error: "Could not send the message. Please try again." });
  }
};

// @route DELETE /telegram/link
exports.unlink = async (req, res) => {
  try {
    const { error } = await supabase.from("telegram_links").delete().eq("user_id", userIdOf(req));
    if (error) throw error;
    res.json({ linked: false });
  } catch (err) {
    console.error("Telegram unlink error:", err.message);
    res.status(500).json({ error: "Could not disconnect Telegram" });
  }
};

// @route POST /telegram/cron  header: x-cron-secret
// Call every 15 minutes from an outside scheduler (e.g. cron-job.org).
exports.cron = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(503).json({ error: "CRON_SECRET is not set" });
  const given = Buffer.from(String(req.get("x-cron-secret") || ""));
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  try {
    res.json(await reminders.runReminders());
  } catch (err) {
    console.error("Cron run failed:", err.message);
    res.status(500).json({ error: "Reminder run failed" });
  }
};

// ---------------------------------------------------------------- the bot

async function handleStart(chat, from, code) {
  const fallbackLang = from?.language_code?.startsWith("hi") ? "hi" : "en";
  const link = code ? await findLink("link_code", code) : null;
  if (!link || !link.link_code_expires_at || new Date(link.link_code_expires_at) < new Date()) {
    const existing = await findLink("chat_id", chat.id);
    return telegram.sendMessage(chat.id, t(existing?.lang || fallbackLang, existing ? "help" : "start_unknown"));
  }

  const now = new Date().toISOString();
  // One Telegram chat belongs to one BlueSpace account.
  await supabase.from("telegram_links").update({ chat_id: null, enabled: false, updated_at: now }).eq("chat_id", chat.id).neq("user_id", link.user_id);
  const { error } = await supabase
    .from("telegram_links")
    .update({ chat_id: chat.id, enabled: true, link_code: null, link_code_expires_at: null, linked_at: now, updated_at: now })
    .eq("user_id", link.user_id);
  if (error) throw error;
  await telegram.sendMessage(chat.id, t(link.lang, "linked", { time: hourLabel(link.remind_hour) }));
}

async function handleMessage(message) {
  if (message.chat?.type !== "private" || typeof message.text !== "string") return;
  const chat = message.chat;
  const [command, arg] = message.text.trim().split(/\s+/, 2);
  const name = command.split("@")[0].toLowerCase(); // "/today@MyBot" also works

  if (name === "/start") return handleStart(chat, message.from, arg);

  const link = await findLink("chat_id", chat.id);
  const lang = link?.lang || (message.from?.language_code?.startsWith("hi") ? "hi" : "en");
  if (!link) return telegram.sendMessage(chat.id, t(lang, "start_unknown"));

  if (name === "/today") {
    if (!(await getPlan(link.user_id)).reminders) return telegram.sendMessage(chat.id, t(lang, "help"));
    return reminders.sendDaily(link, { scheduled: false });
  }
  if (name === "/stop") {
    await reminders.disable(link.user_id);
    return telegram.sendMessage(chat.id, t(lang, "stopped"));
  }
  return telegram.sendMessage(chat.id, t(lang, "help"));
}

// A ✅ button under the daily message: mark that task done.
async function handleCallback(query) {
  const message = query.message;
  const data = String(query.data || "");
  if (!message || data === "noop") return telegram.answerCallbackQuery(query.id);

  const link = await findLink("chat_id", message.chat.id);
  const lang = link?.lang || "en";
  const taskId = data.startsWith("done:") ? data.slice(5) : "";
  if (!link || !UUID_RE.test(taskId)) return telegram.answerCallbackQuery(query.id, t(lang, "not_found"));

  const { data: task, error } = await supabase
    .from("todos")
    .update({ completed: true })
    .eq("id", taskId)
    .eq("user_id", link.user_id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!task) return telegram.answerCallbackQuery(query.id, t(lang, "not_found"));

  await telegram.answerCallbackQuery(query.id, t(lang, "done_toast"));
  // Show the tapped button as done, so the message reads as a checklist.
  const keyboard = message.reply_markup?.inline_keyboard;
  if (keyboard) {
    const updated = keyboard.map((row) =>
      row.map((button) =>
        button.callback_data === data ? { text: button.text.replace("✅", "☑️"), callback_data: "noop" } : button
      )
    );
    await telegram.editReplyMarkup(message.chat.id, message.message_id, { inline_keyboard: updated }).catch(() => {});
  }
}

// @route POST /telegram/webhook  (called by Telegram)
exports.webhook = async (req, res) => {
  if (!telegram.isConfigured()) return res.sendStatus(404);
  if (!telegram.verifyWebhookSecret(req.get("x-telegram-bot-api-secret-token"))) return res.sendStatus(401);

  try {
    const update = req.body || {};
    if (update.callback_query) await handleCallback(update.callback_query);
    else if (update.message) await handleMessage(update.message);
  } catch (err) {
    console.error("Telegram update failed:", err.message);
  }
  // Always 200: a failed update retried by Telegram could send a message twice.
  res.sendStatus(200);
};
