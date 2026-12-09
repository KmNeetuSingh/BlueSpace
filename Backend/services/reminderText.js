// What the Telegram bot says, in English and Hindi, and how the daily message
// is put together. Messages use Telegram's HTML mode, so anything the user
// wrote (task titles, names, goals) is escaped.

const TEXT = {
  en: {
    morning: "☀️ Good morning{{name}}!",
    afternoon: "🌤️ Good afternoon{{name}}!",
    evening: "🌙 Good evening{{name}}!",
    today_header: "<b>Today's tasks ({{count}})</b>",
    tap_to_tick: "Tap a number when you finish that task.",
    more: "…and {{count}} more",
    next_up: "Nothing due today. Next up: <b>{{title}}</b> (due {{date}}).",
    nothing: "Nothing due today. Enjoy your day! 🎉",
    missed_free_one: "⚠️ You have 1 missed task. With Pro, BlueSpace moves missed tasks forward for you automatically.",
    missed_free: "⚠️ You have {{count}} missed tasks. With Pro, BlueSpace moves missed tasks forward for you automatically.",
    missed_one: "⚠️ You have 1 missed task.",
    missed: "⚠️ You have {{count}} missed tasks.",
    fixed_one: "🔧 You missed a day on “{{goal}}”, so I moved 1 task forward. Still on track for {{date}}.",
    fixed: "🔧 You missed some days on “{{goal}}”, so I moved {{count}} tasks forward. Still on track for {{date}}.",
    open_app: "Open BlueSpace",
    linked:
      "✅ Connected to BlueSpace! I'll send your tasks every day at {{time}}.\n\nSend /today to see today's tasks now, or /stop to turn reminders off.",
    start_unknown: "To link your account, open BlueSpace and tap “Connect Telegram”.",
    stopped: "Reminders are off. You can turn them back on in BlueSpace any time.",
    help: "Commands:\n/today: today's tasks\n/stop: turn off daily reminders",
    done_toast: "Marked done ✅",
    not_found: "That task is no longer there.",
  },
  hi: {
    morning: "☀️ सुप्रभात{{name}}!",
    afternoon: "🌤️ नमस्ते{{name}}!",
    evening: "🌙 शुभ संध्या{{name}}!",
    today_header: "<b>आज के कार्य ({{count}})</b>",
    tap_to_tick: "कार्य पूरा होने पर उसका नंबर दबाएं।",
    more: "…और {{count}} कार्य",
    next_up: "आज कोई कार्य नहीं है। अगला: <b>{{title}}</b> ({{date}} तक)।",
    nothing: "आज कोई कार्य नहीं है। दिन का आनंद लें! 🎉",
    missed_free_one: "⚠️ आपका 1 कार्य छूट गया है। प्रो में ब्लूस्पेस छूटे हुए कार्य अपने-आप आगे बढ़ा देता है।",
    missed_free: "⚠️ आपके {{count}} कार्य छूट गए हैं। प्रो में ब्लूस्पेस छूटे हुए कार्य अपने-आप आगे बढ़ा देता है।",
    missed_one: "⚠️ आपका 1 कार्य छूट गया है।",
    missed: "⚠️ आपके {{count}} कार्य छूट गए हैं।",
    fixed_one: "🔧 “{{goal}}” में एक दिन छूट गया, इसलिए मैंने 1 कार्य आगे बढ़ा दिया। आप अब भी {{date}} के लिए सही रास्ते पर हैं।",
    fixed: "🔧 “{{goal}}” में कुछ दिन छूट गए, इसलिए मैंने {{count}} कार्य आगे बढ़ा दिए। आप अब भी {{date}} के लिए सही रास्ते पर हैं।",
    open_app: "ब्लूस्पेस खोलें",
    linked:
      "✅ ब्लूस्पेस से जुड़ गए! मैं हर दिन {{time}} बजे आपके कार्य भेजूंगा।\n\nआज के कार्य अभी देखने के लिए /today भेजें, या रिमाइंडर बंद करने के लिए /stop भेजें।",
    start_unknown: "अपना खाता जोड़ने के लिए ब्लूस्पेस खोलें और “Telegram से जोड़ें” दबाएं।",
    stopped: "रिमाइंडर बंद हैं। आप इन्हें ब्लूस्पेस में कभी भी फिर से चालू कर सकते हैं।",
    help: "कमांड:\n/today: आज के कार्य\n/stop: रोज़ के रिमाइंडर बंद करें",
    done_toast: "पूरा हुआ ✅",
    not_found: "यह कार्य अब मौजूद नहीं है।",
  },
};

const MAX_LISTED = 5;

const escapeHtml = (value) =>
  String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const langOf = (lang) => (TEXT[lang] ? lang : "en");

// t('hi', 'missed', { count: 1 }) picks 'missed_one' when it exists.
function t(lang, key, vars = {}) {
  const dict = TEXT[langOf(lang)];
  const template = (vars.count === 1 && dict[`${key}_one`]) || dict[key] || TEXT.en[key] || key;
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) => String(vars[name] ?? ""));
}

const formatDay = (iso, lang) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(langOf(lang) === "hi" ? "hi-IN" : "en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

const dateOf = (timestamp) => (timestamp || "").slice(0, 10);
const byDue = (a, b) =>
  dateOf(a.due_date).localeCompare(dateOf(b.due_date)) || (a.goal_order ?? 0) - (b.goal_order ?? 0);
const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

// Builds the daily message. tasks are the user's unfinished tasks due within the
// next week (missed ones included). Returns null when a scheduled reminder
// would have nothing useful to say.
function buildDailyMessage({ lang, name, hour, today, tasks, goals, fixes = [], isPro, appUrl, scheduled }) {
  const goalTitle = Object.fromEntries((goals || []).map((g) => [g.id, g.title]));
  const missed = tasks.filter((x) => dateOf(x.due_date) < today).sort(byDue);
  const dueToday = tasks.filter((x) => dateOf(x.due_date) === today).sort(byDue);
  const upcoming = tasks.filter((x) => dateOf(x.due_date) > today).sort(byDue);

  if (scheduled && !dueToday.length && !upcoming.length && !missed.length && !fixes.length) return null;

  const firstName = (name || "").trim().split(/\s+/)[0];
  const greeting = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const lines = [t(lang, greeting, { name: firstName ? `, ${escapeHtml(firstName)}` : "" })];

  for (const fix of fixes) {
    lines.push("", t(lang, "fixed", { goal: escapeHtml(fix.goal), count: fix.missed, date: formatDay(fix.targetDate, lang) }));
  }

  const listed = dueToday.slice(0, MAX_LISTED);
  if (listed.length) {
    lines.push("", t(lang, "today_header", { count: dueToday.length }));
    listed.forEach((task, i) => {
      const goal = task.goal_id && goalTitle[task.goal_id];
      lines.push(`${i + 1}. ${escapeHtml(task.title)}${goal ? ` · 🎯 ${escapeHtml(shorten(goal, 30))}` : ""}`);
    });
    if (dueToday.length > listed.length) lines.push(t(lang, "more", { count: dueToday.length - listed.length }));
    lines.push("", `<i>${t(lang, "tap_to_tick")}</i>`);
  } else if (upcoming.length) {
    lines.push("", t(lang, "next_up", { title: escapeHtml(upcoming[0].title), date: formatDay(dateOf(upcoming[0].due_date), lang) }));
  } else if (!missed.length) {
    lines.push("", t(lang, "nothing"));
  }

  if (missed.length) {
    lines.push("", t(lang, isPro ? "missed" : "missed_free", { count: missed.length }));
  }

  const keyboard = [];
  if (listed.length) {
    keyboard.push(listed.map((task, i) => ({ text: `✅ ${i + 1}`, callback_data: `done:${task.id}` })));
  }
  // Telegram only accepts public https links on buttons.
  if (typeof appUrl === "string" && appUrl.startsWith("https://")) {
    keyboard.push([{ text: t(lang, "open_app"), url: appUrl }]);
  }

  return {
    text: lines.join("\n"),
    reply_markup: keyboard.length ? { inline_keyboard: keyboard } : undefined,
  };
}

module.exports = { t, escapeHtml, buildDailyMessage, langOf };
