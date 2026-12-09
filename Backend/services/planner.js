// Goal plans. The AI decides WHAT to do (an ordered list of tasks with effort
// estimates); this file decides WHEN (due dates). Fixing a plan after missed
// days is the same scheduling run again from today, so it needs no AI call.

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TASKS = 60;

const LANGUAGES = { en: "English", hi: "Hindi (Devanagari script)" };

function parseISODate(value) {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  // Rejects dates like 2026-02-31, which Date would roll into March.
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

const toISODate = (date) => date.toISOString().slice(0, 10);
const todayUTC = () => toISODate(new Date());
const addDays = (iso, n) => toISODate(new Date(parseISODate(iso).getTime() + n * DAY_MS));
const daysBetween = (from, to) => Math.round((parseISODate(to) - parseISODate(from)) / DAY_MS);

// Gives each task a "finish by" date. Work runs from startDate to the day
// before targetDate, so the exam or launch day itself stays free. A task's
// share of the days matches its share of the total effort.
function spreadDueDates(minutesList, startDate, targetDate) {
  const days = Math.max(1, daysBetween(startDate, targetDate));
  const total = minutesList.reduce((sum, m) => sum + m, 0) || 1;
  let doneSoFar = 0;
  return minutesList.map((minutes) => {
    doneSoFar += minutes;
    const dayIndex = Math.ceil((days * doneSoFar) / total) - 1;
    return addDays(startDate, Math.min(days - 1, Math.max(0, dayIndex)));
  });
}

// Short plans get one task a day; long plans get bigger tasks, at most 40.
function planSize(days) {
  const count = Math.min(40, Math.max(5, days));
  return {
    count,
    min: Math.max(3, Math.round(count * 0.75)),
    max: Math.min(MAX_TASKS, Math.round(count * 1.25)),
  };
}

function buildPlanPrompt({ goal, today, targetDate, days, minutesPerDay, lang, size }) {
  const language = LANGUAGES[lang] || LANGUAGES.en;
  return `You are a planning coach. Break the user's goal into a realistic, ordered plan of tasks.

The goal, exactly as the user wrote it:
<goal>${goal}</goal>

Today is ${today}. The deadline is ${targetDate}, ${days} days from today.
The user can spend about ${minutesPerDay} minutes a day, so the whole plan should add up to roughly ${days * minutesPerDay} minutes.
Write every title and step in ${language}.

Return only JSON in this shape:
{"tasks":[{"title":"...","steps":["...","..."],"minutes":60}]}

Rules:
- About ${size.count} tasks (between ${size.min} and ${size.max}), in the order they should be done.
- Each title is one concrete, checkable piece of work that starts with a verb, under 80 characters. Never vague, like "Study more".
- "steps": 1 to 3 short sub-steps, each under 60 characters, with no commas.
- "minutes": a realistic effort estimate for the task.
- Cover the whole goal: basics first, then practice, then review. Add checkpoints such as mock tests or reviews at regular intervals, and keep the last tenth of the plan for revision and a final check.`;
}

function extractJSON(text) {
  try {
    return JSON.parse(text);
  } catch {
    const match = typeof text === "string" && text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

const cleanText = (value, max) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : fallback;
}

// Turns the model's answer into clean tasks, dropping anything malformed.
function parsePlan(text, minutesPerDay) {
  const data = extractJSON(text);
  const raw = Array.isArray(data) ? data : data?.tasks;
  if (!Array.isArray(raw)) return [];

  return raw
    .slice(0, MAX_TASKS)
    .map((task) => ({
      title: cleanText(task?.title, 120),
      // The task list shows notes as a checklist split on commas, so a comma
      // inside a step would cut it in two.
      steps: (Array.isArray(task?.steps) ? task.steps : [])
        .map((step) => cleanText(step, 80).replace(/\s*,\s*/g, "; "))
        .filter(Boolean)
        .slice(0, 4),
      minutes: clampInt(task?.minutes, 5, minutesPerDay * 7, minutesPerDay),
    }))
    .filter((task) => task.title);
}

module.exports = {
  parseISODate,
  todayUTC,
  addDays,
  daysBetween,
  spreadDueDates,
  planSize,
  buildPlanPrompt,
  parsePlan,
  clampInt,
};
