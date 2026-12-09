const supabase = require("../config/supabase");
const gemini = require("../services/gemini");
const { reserveAIUse, releaseAIUse } = require("../services/entitlements");
const { MAX_PROMPT_CHARS } = require("../config/plans");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const userIdOf = (req) => req.user.auth_user_id || req.user.id;

// The frontend expects camelCase fields.
const toClient = (row) => ({
  id: row.id,
  userId: row.user_id,
  title: row.title,
  prompt: row.prompt,
  suggestion: row.suggestion,
  createdAt: row.created_at,
});

// @route   GET /ai
// @desc    Get the logged-in user's AI suggestions, newest first
// @access  Private
exports.getAISuggestions = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("ai_suggestions")
      .select("*")
      .eq("user_id", userIdOf(req))
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;

    res.json({ success: true, count: data.length, data: data.map(toClient) });
  } catch (error) {
    console.error("Error fetching AI suggestions:", error.message);
    res.status(500).json({ success: false, error: "Failed to fetch AI suggestions" });
  }
};

// @route   POST /ai
// @desc    Generate a suggestion, counting it against the user's monthly quota
// @access  Private
exports.createAISuggestion = async (req, res) => {
  const { prompt, title } = req.body;
  const userLanguage = req.headers["x-lang"] || "en";

  if (!prompt?.trim()) {
    return res.status(400).json({ success: false, error: "Prompt is required" });
  }
  if (prompt.length > MAX_PROMPT_CHARS) {
    return res.status(400).json({
      success: false,
      error: `Prompt is too long (max ${MAX_PROMPT_CHARS} characters)`,
    });
  }
  if (!gemini.isConfigured()) {
    return res.status(500).json({
      success: false,
      error: "AI service not configured. Please contact administrator.",
    });
  }

  const userId = userIdOf(req);
  let reservation;
  try {
    reservation = await reserveAIUse(userId);
  } catch (error) {
    console.error("Usage check failed:", error.message);
    return res.status(500).json({ success: false, error: "Could not check your AI quota" });
  }

  if (!reservation.allowed) {
    return res.status(402).json({
      success: false,
      code: "QUOTA_EXCEEDED",
      error: `You have used all ${reservation.usage.limit} AI suggestions for this month.`,
      plan: reservation.plan,
      usage: reservation.usage,
    });
  }

  let enhancedPrompt = prompt.trim();
  if (userLanguage === "hi") {
    enhancedPrompt +=
      "\n\nअपना जवाब हिंदी में दें। हिंदी भाषा का उपयोग करते हुए सुझाव प्रदान करें।";
  }

  let suggestion;
  try {
    suggestion = await gemini.generateText(enhancedPrompt);
  } catch (apiError) {
    console.error("Gemini API Error:", apiError);
    await releaseAIUse(reservation.reservationId); // don't charge quota for our failure
    return res.status(500).json({
      success: false,
      error: "Failed to generate response from AI service",
    });
  }

  const { data, error } = await supabase
    .from("ai_suggestions")
    .insert({
      user_id: userId,
      title: title?.trim() || "AI Suggestion",
      prompt,
      suggestion,
    })
    .select("*")
    .single();

  if (error) {
    console.error("Could not save AI suggestion:", error.message);
    await releaseAIUse(reservation.reservationId);
    return res.status(500).json({ success: false, error: "Failed to save AI suggestion" });
  }

  res.status(201).json({ success: true, data: toClient(data), usage: reservation.usage });
};

// @route   DELETE /ai/:id
// @desc    Delete one of the user's AI suggestions (does not refund quota)
// @access  Private
exports.deleteAISuggestion = async (req, res) => {
  const suggestionId = req.params.id;
  if (!UUID_RE.test(suggestionId)) {
    return res.status(404).json({ success: false, error: "AI suggestion not found" });
  }

  try {
    const { data, error } = await supabase
      .from("ai_suggestions")
      .delete()
      .eq("id", suggestionId)
      .eq("user_id", userIdOf(req))
      .select("id");
    if (error) throw error;

    if (!data.length) {
      return res.status(404).json({ success: false, error: "AI suggestion not found" });
    }
    res.json({ success: true, message: "AI suggestion deleted successfully" });
  } catch (error) {
    console.error("Delete Error:", error.message);
    res.status(500).json({ success: false, error: "Failed to delete AI suggestion" });
  }
};
