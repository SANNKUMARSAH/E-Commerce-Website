
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const { listOrders, updateOrderStatus } = require("../controllers/adminOrderController");

router.get("/orders", protect, admin, listOrders);
router.patch("/orders/:id/status", protect, admin, updateOrderStatus);

// Admin dashboard test
router.get("/dashboard", protect, admin, (req, res) => {
    res.status(200).json({
        success: true,
        message: "Admin dashboard access granted"
    });
});

module.exports = router;
