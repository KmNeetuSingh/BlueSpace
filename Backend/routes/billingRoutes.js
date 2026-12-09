const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const billing = require("../controllers/billingController");

// The webhook route is mounted in server.js, because it needs the raw request body.
router.get("/plans", billing.getPlans);
router.get("/status", auth, billing.getStatus);
router.post("/checkout", auth, billing.createCheckout);
router.post("/portal", auth, billing.createPortal);

module.exports = router;
