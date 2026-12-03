const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
    {
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true
        },

        seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },

        name: {
            type: String,
            required: true
        },

        image: {
            type: String,
            required: true
        },

        price: {
            type: Number,
            required: true,
            min: 0
        },

        quantity: {
            type: Number,
            required: true,
            min: 1
        },

        subtotal: {
            type: Number,
            required: true,
            min: 0
        }
    },
    { _id: true }
);

const addressSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true
        },

        phone: {
            type: String,
            required: true
        },

        address: {
            type: String,
            required: true
        },

        city: {
            type: String,
            required: true
        },

        state: {
            type: String,
            required: true
        },

        pincode: {
            type: String,
            required: true
        }
    },
    { _id: false }
);

const orderSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        orderItems: {
            type: [orderItemSchema],
            required: true
        },

        shippingAddress: {
            type: addressSchema,
            required: true
        },

        subtotal: {
            type: Number,
            required: true,
            min: 0
        },

        deliveryFee: {
            type: Number,
            default: 0,
            min: 0
        },

        totalAmount: {
            type: Number,
            required: true,
            min: 0
        },

        paymentMethod: {
            type: String,
            enum: ["COD", "Online", "Demo"],
            default: "COD"
        },

        paymentStatus: {
            type: String,
            enum: ["Pending", "Paid", "Failed", "Refunded", "Simulated"],
            default: "Pending"
        },

        orderStatus: {
            type: String,
            enum: [
                "Pending",
                "Confirmed",
                "Processing",
                "Shipped",
                "Out for Delivery",
                "Delivered",
                "Cancelled"
            ],
            default: "Pending"
        },

        deliveredAt: Date,
        shipment: {
            courier: { type: String, maxlength: 60 },
            awb: { type: String, maxlength: 35 }
        },
        returnCase: {
            status: { type: String, enum: ["Requested", "Approved", "Rejected", "Received"] },
            reason: { type: String, maxlength: 400 },
            requestedAt: Date,
            receivedAt: Date
        },
        refund: {
            id: String,
            status: { type: String, enum: ["pending", "processed", "failed"] }
        },
        settlements: [{
            _id: false,
            seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
            amount: { type: Number, required: true, min: 0 },
            reference: { type: String, required: true, maxlength: 80 },
            recordedAt: { type: Date, required: true }
        }],

        paymentId: {
            type: String,
            default: ""
        },

        razorpayOrderId: {
            type: String,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

const Order = mongoose.model("Order", orderSchema);

module.exports = Order;