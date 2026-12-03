const mongoose = require("mongoose");
const Order = require("../models/Order");

const nextStatus = new Map([
    ["Pending", "Confirmed"],
    ["Confirmed", "Processing"],
    ["Processing", "Shipped"],
    ["Shipped", "Out for Delivery"],
    ["Out for Delivery", "Delivered"]
]);

async function listOrders(req, res) {
    const { status } = req.query;
    const allowed = ["Pending", "Confirmed", "Processing", "Shipped", "Out for Delivery", "Delivered", "Cancelled"];
    if (status && !allowed.includes(status)) {
        return res.status(400).json({ success: false, message: "Invalid order status." });
    }
    const orders = await Order.find(status ? { orderStatus: status } : {})
        .sort({ createdAt: -1 }).limit(100).lean();
    return res.json({
        success: true,
        orders: orders.map(order => ({
            ...order,
            nextStatus: order.paymentMethod === "Online" && order.paymentStatus !== "Paid"
                ? null : nextStatus.get(order.orderStatus) || null
        }))
    });
}

async function updateOrderStatus(req, res) {
    const { id } = req.params;
    const status = req.body?.status;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, message: "Invalid order ID." });

    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ success: false, message: "Order not found." });
    if (status === order.orderStatus) return res.json({ success: true, order });
    if (!status || nextStatus.get(order.orderStatus) !== status) {
        return res.status(409).json({ success: false, message: "This status change is not available." });
    }
    if (order.paymentMethod === "Online" && order.paymentStatus !== "Paid") {
        return res.status(409).json({ success: false, message: "Wait for online payment before fulfillment." });
    }

    const updated = await Order.findOneAndUpdate(
        { _id: id, orderStatus: order.orderStatus, paymentStatus: order.paymentStatus },
        { $set: { orderStatus: status, ...(status === "Delivered" ? { deliveredAt: new Date() } : {}) } },
        { returnDocument: "after", runValidators: true }
    );
    if (!updated) return res.status(409).json({ success: false, message: "Order changed. Refresh and try again." });
    return res.json({ success: true, order: updated });
}

module.exports = { listOrders, updateOrderStatus };
