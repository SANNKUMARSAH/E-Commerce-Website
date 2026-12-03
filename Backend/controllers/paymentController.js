const crypto = require("crypto");
const Order = require("../models/Order");

const razorpayConfigured = () =>
    Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

const authorization = () => "Basic " + Buffer.from(
    `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
).toString("base64");

function paymentDetails(order, id = order.razorpayOrderId) {
    return {
        success: true,
        keyId: process.env.RAZORPAY_KEY_ID,
        razorpayOrderId: id,
        amount: Math.round(order.totalAmount * 100),
        currency: "INR"
    };
}

// ==========================================
// STEP 1: CREATE A RAZORPAY ORDER
// POST /api/payment/create   { orderId }
// ==========================================
const createPayment = async (req, res) => {
    try {
        if (!razorpayConfigured()) {
            return res.status(503).json({
                success: false,
                message: "Online payments are not configured yet"
            });
        }

        const { orderId } = req.body;

        const order = await Order.findOne({
            _id: orderId,
            user: req.user.userId
        });

        if (!order) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        if (order.paymentMethod !== "Online") {
            return res.status(400).json({ success: false, message: "This order is not an online payment order" });
        }

        if (order.paymentStatus === "Paid") {
            return res.status(400).json({ success: false, message: "This order is already paid" });
        }

        if (order.orderStatus === "Cancelled") {
            return res.status(400).json({ success: false, message: "This order was cancelled" });
        }

        if (order.razorpayOrderId) return res.json(paymentDetails(order));

        // Amount is always taken from OUR database, never from the browser
        const response = await fetch("https://api.razorpay.com/v1/orders", {
            method: "POST",
            signal: AbortSignal.timeout(10000),
            headers: {
                "Content-Type": "application/json",
                Authorization: authorization()
            },
            body: JSON.stringify({
                amount: Math.round(order.totalAmount * 100), // paise
                currency: "INR",
                receipt: String(order._id)
            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("Razorpay error:", data);
            return res.status(502).json({
                success: false,
                message: "Could not start payment. Please try again."
            });
        }

        const saved = await Order.findOneAndUpdate(
            { _id: order._id, orderStatus: { $ne: "Cancelled" }, paymentStatus: "Pending", razorpayOrderId: { $in: ["", null] } },
            { $set: { razorpayOrderId: data.id } },
            { returnDocument: "after" }
        );
        const payable = saved || await Order.findOne({
            _id: order._id, orderStatus: { $ne: "Cancelled" }, paymentStatus: "Pending", razorpayOrderId: { $nin: ["", null] }
        });
        if (!payable) return res.status(409).json({ success: false, message: "This order is no longer payable." });
        return res.json(paymentDetails(payable));
    } catch (error) {
        console.error("Create Payment Error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// ==========================================
// STEP 2: VERIFY THE PAYMENT SIGNATURE
// POST /api/payment/verify
// { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature }
// ==========================================
const verifyPayment = async (req, res) => {
    try {
        if (!razorpayConfigured()) {
            return res.status(503).json({ success: false, message: "Online payments are not configured yet" });
        }

        const {
            orderId,
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature
        } = req.body;

        if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            return res.status(400).json({ success: false, message: "Missing payment details" });
        }

        const order = await Order.findOne({
            _id: orderId,
            user: req.user.userId
        });

        if (!order || order.razorpayOrderId !== razorpay_order_id) {
            return res.status(404).json({ success: false, message: "Order not found" });
        }

        if (order.orderStatus === "Cancelled") {
            return res.status(409).json({ success: false, message: "This order was cancelled." });
        }

        // Idempotent callbacks for an already verified payment.
        if (order.paymentStatus === "Paid" && order.paymentId === razorpay_payment_id) {
            return res.status(200).json({ success: true, message: "Payment already verified", order });
        }

        const expected = crypto
            .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest("hex");

        const a = Buffer.from(expected);
        const b = Buffer.from(String(razorpay_signature));

        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            return res.status(400).json({ success: false, message: "Payment verification failed" });
        }

        const paymentResponse = await fetch(
            "https://api.razorpay.com/v1/payments/" + encodeURIComponent(razorpay_payment_id),
            { headers: { Authorization: authorization() }, signal: AbortSignal.timeout(10000) }
        );
        if (!paymentResponse.ok) return res.status(502).json({ success: false, message: "Could not verify payment with the provider." });
        const payment = await paymentResponse.json();
        if (payment.order_id !== order.razorpayOrderId || payment.amount !== Math.round(order.totalAmount * 100) ||
            payment.currency !== "INR" || payment.status !== "captured") {
            return res.status(409).json({ success: false, message: "Payment has not been captured for this order." });
        }

        const updated = await Order.findOneAndUpdate(
            { _id: order._id, orderStatus: "Pending", paymentStatus: "Pending", razorpayOrderId: razorpay_order_id },
            { $set: { paymentStatus: "Paid", paymentId: razorpay_payment_id, orderStatus: "Confirmed" } },
            { returnDocument: "after" }
        );
        const verified = updated || await Order.findOne({ _id: order._id, paymentStatus: "Paid", paymentId: razorpay_payment_id });
        if (!verified) return res.status(409).json({ success: false, message: "The order changed during payment." });
        return res.json({ success: true, message: "Payment successful", order: verified });
    } catch (error) {
        console.error("Verify Payment Error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

module.exports = { createPayment, verifyPayment, razorpayConfigured };
