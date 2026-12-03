const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        phone: {
            type: String,
            trim: true,
            default: ""
        },

        password: {
            type: String,
            required: true,
            minlength: 6
        },

        sellerShop: { type: String, trim: true, maxlength: 80, default: "" },
        sellerApplication: { type: String, enum: ["", "pending", "approved"], default: "" },

        role: {
            type: String,
            enum: ["user", "admin", "seller"],
            default: "user"
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("User", userSchema);