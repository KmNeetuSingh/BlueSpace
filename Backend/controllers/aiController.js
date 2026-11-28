const { GoogleGenerativeAI } = require("@google/generative-ai");
const { v4: uuidv4 } = require("uuid");
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({
  // gemini-2.0-flash was shut down on 1 June 2026
  model: process.env.GEMINI_MODEL || "gemini-3.6-flash",
});
let aiSuggestions = [];

// @route   GET /api/ai
// @desc    Get all AI suggestions for logged-in user
// @access  Private
exports.getAISuggestions = async (req, res) => {
  try {
    const userSuggestions = aiSuggestions.filter(
      (suggestion) => suggestion.userId === req.user.id
    );

    res.json({
      success: true,
      count: userSuggestions.length,
      data: userSuggestions,
    });
  } catch (error) {
    console.error("Error fetching AI suggestions:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch AI suggestions",
    });
  }
};

// @route   POST /api/ai
// @desc    Create new AI suggestion
// @access  Private
exports.createAISuggestion = async (req, res) => {
  try {
    const { prompt, title } = req.body;
    const userLanguage = req.headers["x-lang"] || "en";

    if (!prompt?.trim()) {
      return res.status(400).json({
        success: false,
        error: "Prompt is required",
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        success: false,
        error: "AI service not configured. Please contact administrator.",
      });
    }

    let enhancedPrompt = prompt.trim();
    if (userLanguage === "hi") {
      enhancedPrompt +=
        "\n\nअपना जवाब हिंदी में दें। हिंदी भाषा का उपयोग करते हुए सुझाव प्रदान करें।";
    }

    // ✅ Call Gemini API
    let suggestion;
    try {
      const result = await model.generateContent(enhancedPrompt);
      suggestion = result.response.text();
    } catch (apiError) {
      console.error("Gemini API Error:", apiError);
      return res.status(500).json({
        success: false,
        error: "Failed to generate response from AI service",
      });
    }

    const aiSuggestion = {
      id: uuidv4(),
      userId: req.user.id,
      title: title || "AI Suggestion",
      prompt,
      suggestion,
      createdAt: new Date().toISOString(),
    };

    aiSuggestions.push(aiSuggestion);

    res.status(201).json({
      success: true,
      data: aiSuggestion,
    });
  } catch (error) {
    console.error("AI Generation Error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Failed to generate AI suggestion",
    });
  }
};

// @route   DELETE /api/ai/:id
// @desc    Delete AI suggestion
// @access  Private
exports.deleteAISuggestion = async (req, res) => {
  try {
    const suggestionId = req.params.id;
    const suggestionIndex = aiSuggestions.findIndex((s) => s.id === suggestionId);

    if (suggestionIndex === -1) {
      return res.status(404).json({
        success: false,
        error: "AI suggestion not found",
      });
    }

    if (aiSuggestions[suggestionIndex].userId !== req.user.id) {
      return res.status(403).json({
        success: false,
        error: "Not authorized to delete this suggestion",
      });
    }

    aiSuggestions.splice(suggestionIndex, 1);

    res.json({
      success: true,
      message: "AI suggestion deleted successfully",
    });
  } catch (error) {
    console.error("Delete Error:", error);
    res.status(500).json({
      success: false,
      error: "Failed to delete AI suggestion",
    });
  }
};
