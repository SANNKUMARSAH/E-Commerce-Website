const router = require("express").Router();
const mongoose = require("mongoose");
const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const Order = require("../models/Order");
const Product = require("../models/Product");

const returnWindowMs = 7 * 24 * 60 * 60 * 1000;
const inReturnWindow = order => Date.now() < new Date(order.deliveredAt || order.updatedAt).getTime() + returnWindowMs;
const fail = (res, status, message) => res.status(status).json({ message });
const ownOrder = req => ({ _id: req.params.id, user: req.user.id });
const validCode = (value, limit) => typeof value === "string" && new RegExp("^[a-zA-Z0-9-]{3," + limit + "}$").test(value);
const noOpenReturn = { $or: [{ "returnCase.status": null }, { "returnCase.status": "Rejected" }] };

router.use(protect);

router.post("/:id/return", async (req, res) => {
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (reason.length < 5 || reason.length > 400) return fail(res, 400, "Enter a return reason of 5 to 400 characters.");
    const order = await Order.findOne(ownOrder(req));
    if (!order) return fail(res, 404, "Order not found.");
    if (order.orderStatus !== "Delivered" || !inReturnWindow(order)) return fail(res, 409, "This order is outside the return window.");
    const saved = await Order.updateOne(
        { ...ownOrder(req), orderStatus: "Delivered", "returnCase.status": null, "settlements.0": { $exists: false } },
        { $set: { returnCase: { status: "Requested", reason, requestedAt: new Date() } } }
    );
    if (!saved.modifiedCount) return fail(res, 409, "A return already exists or this order has been settled.");
    return res.status(201).json({ success: true });
});

router.get("/:id/tracking", async (req, res) => {
    const order = await Order.findOne(ownOrder(req)).select("shipment orderStatus").lean();
    if (!order) return fail(res, 404, "Order not found.");
    if (!order.shipment?.awb) return fail(res, 404, "Tracking has not been assigned.");
    const token = process.env.SHIPROCKET_API_TOKEN;
    if (!token || order.shipment.courier !== "Shiprocket") {
        return res.json({ shipment: order.shipment, status: order.orderStatus });
    }
    try {
        const response = await fetch("https://apiv2.shiprocket.in/v1/external/courier/track/awb/" + encodeURIComponent(order.shipment.awb), {
            headers: { Authorization: "Bearer " + token }, signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) return fail(res, 502, "Courier tracking is temporarily unavailable.");
        const body = await response.json();
        const activity = body.tracking_data?.shipment_track_activities?.[0];
        const status = body.tracking_data?.shipment_track?.[0]?.current_status || order.orderStatus;
        return res.json({ shipment: order.shipment, status, activity: activity?.activity || "", updated: activity?.date || "" });
    } catch {
        return fail(res, 502, "Courier tracking is temporarily unavailable.");
    }
});

router.patch("/:id/shipment", admin, async (req, res) => {
    const { courier, awb } = req.body || {};
    if (typeof courier !== "string" || !courier.trim() || courier.length > 60 || !validCode(awb, 35)) {
        return fail(res, 400, "Enter a courier name and valid AWB number.");
    }
    const saved = await Order.updateOne({ _id: req.params.id, orderStatus: { $nin: ["Cancelled", "Delivered"] } },
        { $set: { shipment: { courier: courier.trim(), awb } } });
    if (!saved.matchedCount) return fail(res, 409, "This order cannot be updated.");
    return res.json({ success: true });
});

router.patch("/:id/return", admin, async (req, res) => {
    const status = req.body?.status;
    if (!["Approved", "Rejected", "Received"].includes(status)) return fail(res, 400, "Invalid return decision.");
    if (status !== "Received") {
        const saved = await Order.updateOne({ _id: req.params.id, "returnCase.status": "Requested" }, { $set: { "returnCase.status": status } });
        if (!saved.modifiedCount) return fail(res, 409, "The request is no longer pending.");
        return res.json({ success: true });
    }
    const received = await mongoose.connection.transaction(async session => {
        const order = await Order.findOneAndUpdate(
            { _id: req.params.id, "returnCase.status": "Approved" },
            { $set: { "returnCase.status": "Received", "returnCase.receivedAt": new Date() } },
            { session, returnDocument: "after" }
        );
        if (!order) return false;
        for (const item of order.orderItems) {
            await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
        }
        return true;
    });
    if (!received) return fail(res, 409, "Approve the return before marking it received.");
    return res.json({ success: true });
});

router.post("/:id/refund", admin, async (req, res) => {
    const order = await Order.findOne({ _id: req.params.id, "returnCase.status": "Received", paymentMethod: "Online" });
    if (!order || !order.paymentId || !["Paid", "Refunded"].includes(order.paymentStatus)) {
        return fail(res, 409, "A received return with a captured online payment is required.");
    }
    if (order.refund?.status === "processed") return res.json({ refund: order.refund });
    const { RAZORPAY_KEY_ID: key, RAZORPAY_KEY_SECRET: secret } = process.env;
    if (!key || !secret) return fail(res, 503, "Razorpay is not configured.");
    const headers = { Authorization: "Basic " + Buffer.from(key + ":" + secret).toString("base64") };
    try {
        const url = "https://api.razorpay.com/v1/payments/" + encodeURIComponent(order.paymentId) + "/refund";
        const response = order.refund?.id
            ? await fetch(url + "s/" + encodeURIComponent(order.refund.id), { headers, signal: AbortSignal.timeout(10000) })
            : await fetch(url, {
                method: "POST", signal: AbortSignal.timeout(10000),
                headers: { ...headers, "Content-Type": "application/json", "X-Refund-Idempotency": "return-" + order.id },
                body: JSON.stringify({ amount: Math.round(order.totalAmount * 100), speed: "normal" })
            });
        if (!response.ok) return fail(res, 502, "Razorpay could not confirm the refund. Retry to check the same request.");
        const result = await response.json();
        if (!result.id || result.payment_id !== order.paymentId || result.amount !== Math.round(order.totalAmount * 100) ||
            !["pending", "processed", "failed"].includes(result.status)) return fail(res, 502, "Unexpected refund response from Razorpay.");
        const refund = { id: result.id, status: result.status };
        await Order.updateOne({ _id: order.id, "refund.status": { $ne: "processed" } }, {
            $set: { refund, ...(result.status === "processed" ? { paymentStatus: "Refunded" } : {}) }
        });
        return res.json({ refund });
    } catch {
        return fail(res, 502, "Refund status unavailable. Retry to check the same request.");
    }
});

router.post("/:id/settlements", admin, async (req, res) => {
    const { seller, reference } = req.body || {};
    if (!isValidObjectId(seller) || !validCode(reference, 80)) return fail(res, 400, "Enter a seller and valid settlement reference.");
    const order = await Order.findById(req.params.id);
    if (!order || order.orderStatus !== "Delivered" || inReturnWindow(order) || order.paymentStatus !== "Paid") {
        return fail(res, 409, "Only paid, delivered orders outside the return window can be settled.");
    }
    const paise = order.orderItems.filter(item => String(item.seller) === seller)
        .reduce((total, item) => total + Math.round(item.subtotal * 100), 0);
    if (!paise) return fail(res, 400, "This order has no eligible items for that seller.");
    const result = await Order.updateOne(
        { _id: order.id, orderStatus: "Delivered", paymentStatus: "Paid", "settlements.seller": { $ne: seller }, ...noOpenReturn },
        { $push: { settlements: { seller, reference, amount: paise / 100, recordedAt: new Date() } } }
    );
    if (!result.modifiedCount) return fail(res, 409, "This seller is already settled or a return is open.");
    return res.json({ success: true });
});

router.post("/:id/cod-collected", admin, async (req, res) => {
    const saved = await Order.updateOne(
        { _id: req.params.id, orderStatus: "Delivered", paymentMethod: "COD", paymentStatus: "Pending" },
        { $set: { paymentStatus: "Paid" } }
    );
    if (!saved.modifiedCount) return fail(res, 409, "No delivered COD payment is awaiting confirmation.");
    return res.json({ success: true });
});

module.exports = router;
