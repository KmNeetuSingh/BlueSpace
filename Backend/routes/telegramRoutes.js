const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const telegram = require("../controllers/telegramController");

// Called by Telegram and by the scheduler, not by users: no login.
router.post("/webhook", telegram.webhook);
router.post("/cron", telegram.cron);

router.get("/status", auth, telegram.getStatus);
router.post("/link", auth, telegram.createLink);
router.put("/settings", auth, telegram.updateSettings);
router.post("/test", auth, telegram.sendNow);
router.delete("/link", auth, telegram.unlink);

module.exports = router;
