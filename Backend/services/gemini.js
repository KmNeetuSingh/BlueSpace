const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({
  // gemini-2.0-flash was shut down on 1 June 2026
  model: process.env.GEMINI_MODEL || "gemini-3.6-flash",
});

const isConfigured = () => Boolean(process.env.GEMINI_API_KEY);

async function generateText(prompt) {
  const result = await model.generateContent(prompt);
  return result.response.text();
}

// Asks Gemini to answer with JSON only. The caller still validates the result.
async function generateJSON(prompt) {
  const result = await model.generateContent({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
  });
  return result.response.text();
}

module.exports = { isConfigured, generateText, generateJSON };
