const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();

// Import routes
const supabase = require("./config/supabase");
const taskRoutes = require("./routes/taskRoutes");
const aiRoutes = require("./routes/aiRoute");
const authRoutes = require("./routes/authRoutes");
const billingRoutes = require("./routes/billingRoutes");
const goalRoutes = require("./routes/goalRoutes");
const telegramRoutes = require("./routes/telegramRoutes");
const reminders = require("./services/reminders");
const billingController = require("./controllers/billingController");

const app = express();
const PORT = process.env.PORT || 3000;

// CORS configuration
app.use(cors({
  origin: [
    "https://blue-space-two.vercel.app", 
    "http://localhost:5173",             
  ],
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  credentials: true,
}));

// Handle preflight requests
// app.options("/*", cors());

// Dodo signs the exact bytes it sends, so the webhook must read the raw body.
// It is registered before express.json(), which would otherwise consume it.
app.post("/billing/webhook", express.raw({ type: "application/json" }), billingController.handleWebhook);

// Middleware
app.use(express.json());

// Routes
app.use("/tasks", taskRoutes);
app.use("/ai", aiRoutes);
app.use("/auth", authRoutes);
app.use("/billing", billingRoutes);
app.use("/goals", goalRoutes);
app.use("/telegram", telegramRoutes);

// Health check
app.get("/health", (req, res) => {
  res.send("Server Health is good.");
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Global error handler:", err);
  res.status(500).json({
    error: "Internal server error",
    message:
      process.env.NODE_ENV === "development"
        ? err.message
        : "Something went wrong",
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Start the server
app.listen(PORT, () => {
  console.log(` Server is running on port ${PORT}`);
  reminders.start(); // Telegram webhook + reminder timer, if TELEGRAM_BOT_TOKEN is set
});
