const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const goals = require("../controllers/goalsController");

router.get("/", auth, goals.listGoals);
router.post("/", auth, goals.createGoal);
router.post("/:id/reschedule", auth, goals.rescheduleGoal);
router.delete("/:id", auth, goals.deleteGoal);

module.exports = router;
