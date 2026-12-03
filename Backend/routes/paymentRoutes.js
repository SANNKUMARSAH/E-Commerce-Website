const express = require("express");
const { demoPaymentEnabled } = require("../config/payment");

const {
    createPayment,
    verifyPayment,
    razorpayConfigured
} = require("../controllers/paymentController");

const protect = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/status", (_req, res) => res.json({ onlinePayment: razorpayConfigured(), demoPayment: demoPaymentEnabled() }));

router.post("/create", protect, createPayment);
router.post("/verify", protect, verifyPayment);

module.exports = router;
