const mongoose = require("mongoose");
const { demoPaymentEnabled } = require("../config/payment");
const Order = require("../models/Order");
const Cart = require("../models/Cart");
const Product = require("../models/Product");


// ==========================================
// CREATE ORDER
// ==========================================

class OrderError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function sendOrderError(res, error) {
    if (error instanceof OrderError) {
        return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error("Order operation failed:", error.name);
    return res.status(500).json({ success: false, message: "Unable to update the order. Please try again." });
}

function normalizeAddress(address) {
    const shippingAddress = {};
    for (const [field, length] of Object.entries({ name: 120, phone: 25, address: 300, city: 100, state: 100, pincode: 15 })) {
        const value = typeof address?.[field] === "string" ? address[field].trim() : "";
        if (!value || value.length > length) throw new OrderError(400, "Complete shipping address is required.");
        shippingAddress[field] = value;
    }
    return shippingAddress;
}

const createOrder = async (req, res) => {
    try {
        const { shippingAddress: address, paymentMethod = "COD" } = req.body || {};
        const shippingAddress = normalizeAddress(address);
        if (!["COD", "Online", "Demo"].includes(paymentMethod)) throw new OrderError(400, "Invalid payment method.");
        if (paymentMethod === "Demo" && !demoPaymentEnabled()) {
            throw new OrderError(400, "Demo payment is disabled.");
        }
        if (paymentMethod === "Online" && !(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)) {
            throw new OrderError(503, "Online payment is unavailable. Choose cash on delivery.");
        }

        const order = await mongoose.connection.transaction(async session => {
            const cart = await Cart.findOne({ user: req.user.userId }).session(session);
            if (!cart?.items.length) throw new OrderError(400, "Your cart is empty.");

            const orderItems = [];
            let subtotalPaise = 0;
            for (const { product: id, quantity } of cart.items) {
                if (!Number.isInteger(quantity) || quantity < 1) throw new OrderError(400, "Invalid cart quantity.");
                const product = await Product.findOneAndUpdate(
                    { _id: id, isActive: true, stock: { $gte: quantity } },
                    { $inc: { stock: -quantity } },
                    { session }
                );
                if (!product) throw new OrderError(409, "An item is no longer available in that quantity. Please review your cart.");

                const pricePaise = Math.round(product.price * 100);
                const linePaise = pricePaise * quantity;
                subtotalPaise += linePaise;
                orderItems.push({
                    product: product._id, seller: product.seller || null, name: product.name, image: product.image,
                    price: pricePaise / 100, quantity, subtotal: linePaise / 100
                });
            }
            const deliveryFee = subtotalPaise >= 50000 ? 0 : 50;
            const subtotal = subtotalPaise / 100;
            const [created] = await Order.create([{
                user: req.user.userId, orderItems, shippingAddress, subtotal, deliveryFee,
                totalAmount: subtotal + deliveryFee, paymentMethod,
                paymentStatus: paymentMethod === "Demo" ? "Simulated" : "Pending"
            }], { session });
            cart.items = [];
            await cart.save({ session });
            return created;
        });

        return res.status(201).json({ success: true, message: "Order placed successfully", order });
    } catch (error) {
        return sendOrderError(res, error);
    }
};

// ==========================================
// GET MY ORDERS
// ==========================================

const getMyOrders = async (req, res) => {
    try {
        const orders = await Order.find({
            user: req.user.userId
        })
            .select("-settlements").populate("orderItems.product")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: orders.length,
            orders
        });

    } catch (error) {
        console.error("Get Orders Error:", error);

        res.status(500).json({
            success: false,
            message: "Server error",
            error: process.env.NODE_ENV === "production" ? undefined : error.message
        });
    }
};


// ==========================================
// GET SINGLE ORDER
// ==========================================

const getOrderById = async (req, res) => {
    try {
        const order = await Order.findOne({
            _id: req.params.id,
            user: req.user.userId
        }).select("-settlements").populate("orderItems.product");

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        res.status(200).json({
            success: true,
            order
        });

    } catch (error) {
        console.error("Get Order Error:", error);

        res.status(500).json({
            success: false,
            message: "Server error",
            error: process.env.NODE_ENV === "production" ? undefined : error.message
        });
    }
};


// ==========================================
// CANCEL ORDER
// ==========================================

const cancelOrder = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) throw new OrderError(400, "Invalid order ID.");
        const order = await mongoose.connection.transaction(async session => {
            const current = await Order.findOne({ _id: req.params.id, user: req.user.userId }).session(session);
            if (!current) throw new OrderError(404, "Order not found.");
            if (current.orderStatus === "Cancelled") return current;
            if (!["Pending", "Confirmed", "Processing"].includes(current.orderStatus)) {
                throw new OrderError(409, "This order can no longer be cancelled online.");
            }
            if (current.paymentStatus === "Paid" || current.razorpayOrderId) {
                throw new OrderError(409, "Contact support to cancel an order with an online payment in progress or already paid.");
            }
            for (const item of current.orderItems) {
                await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
            }
            current.orderStatus = "Cancelled";
            await current.save({ session });
            return current;
        });
        return res.json({ success: true, message: "Order cancelled successfully", order });
    } catch (error) {
        return sendOrderError(res, error);
    }
};

module.exports = {
    createOrder,
    getMyOrders,
    getOrderById,
    cancelOrder
};