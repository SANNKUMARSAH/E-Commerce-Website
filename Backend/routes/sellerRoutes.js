const router = require("express").Router();
const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const User = require("../models/User");
const Product = require("../models/Product");
const Order = require("../models/Order");
const { isValidObjectId } = require("mongoose");

router.use(protect);

router.get("/profile", async (req, res) => {
    const user = await User.findById(req.user.id).select("role sellerShop sellerApplication");
    if (!user) return res.status(404).json({ message: "Account not found." });
    return res.json({ user });
});

router.post("/apply", async (req, res) => {
    const name = typeof req.body?.shopName === "string" ? req.body.shopName.trim() : "";
    if (name.length < 3 || name.length > 80) return res.status(400).json({ message: "Enter a shop name between 3 and 80 characters." });
    const user = await User.findOneAndUpdate(
        { _id: req.user.id, role: "user", sellerApplication: { $ne: "pending" } },
        { $set: { sellerShop: name, sellerApplication: "pending" } },
        { returnDocument: "after", projection: "role sellerShop sellerApplication" }
    );
    if (!user) return res.status(409).json({ message: "This account cannot submit another application." });
    return res.status(201).json({ user });
});

router.get("/applications", admin, async (_req, res) => {
    const applicants = await User.find({ role: "user", sellerApplication: "pending" })
        .select("name sellerShop").sort({ updatedAt: 1 }).limit(100);
    return res.json({ applicants });
});

router.post("/applications/:id/approve", admin, async (req, res) => {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid application ID." });
    const result = await User.updateOne(
        { _id: req.params.id, role: "user", sellerApplication: "pending" },
        { $set: { sellerApplication: "approved", role: "seller" } }
    );
    if (!result.modifiedCount) return res.status(409).json({ message: "There is no open application for this account." });
    return res.json({ success: true });
});

router.get("/settlements", async (req, res) => {
    const seller = await User.findOne({ _id: req.user.id, role: "seller" }).select("_id");
    if (!seller) return res.status(403).json({ message: "Approved seller access is required." });
    const settlements = await Order.aggregate([
        { $match: { "settlements.seller": seller._id } },
        { $unwind: "$settlements" },
        { $match: { "settlements.seller": seller._id } },
        { $sort: { "settlements.recordedAt": -1 } },
        { $limit: 100 },
        { $project: { amount: "$settlements.amount", reference: "$settlements.reference", recordedAt: "$settlements.recordedAt" } }
    ]);
    return res.json({ settlements });
});

router.use("/products", async (req, res, next) => {
    const seller = await User.findOne({ _id: req.user.id, role: "seller" }).select("sellerShop");
    if (!seller) return res.status(403).json({ message: "Approved seller access is required." });
    req.seller = seller;
    next();
});

router.get("/products", async (req, res) => {
    const products = await Product.find({ seller: req.seller.id }).sort({ createdAt: -1 }).limit(100);
    return res.json({ products });
});

function productFields(body = {}) {
    const data = {};
    for (const [key, max] of Object.entries({ name: 100, category: 50, shortDescription: 220, description: 3000, image: 500 })) {
        const value = typeof body[key] === "string" ? body[key].trim() : "";
        if (!value || value.length > max) return null;
        data[key] = value;
    }
    const price = body.price;
    const stock = body.stock;
    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0 || price > 1000000 ||
        !Number.isInteger(stock) || stock < 0 || stock > 100000) return null;
    let safeImage = /^image\/[\w.-]+\.(?:png|jpe?g|webp|avif)$/i.test(data.image);
    if (!safeImage) {
        try {
            safeImage = new URL(data.image).protocol === "https:";
        } catch { /* Leave the image invalid. */ }
    }
    if (!safeImage) return null;
    const roundedPrice = Math.round(price * 100) / 100;
    if (!roundedPrice) return null;
    return { ...data, price: roundedPrice, oldPrice: roundedPrice, discount: 0, stock };
}

router.post("/products", async (req, res) => {
    const fields = productFields(req.body);
    if (!fields) return res.status(400).json({ message: "Enter valid listing details, price, stock and an image path or HTTPS URL." });
    const product = await Product.create({ ...fields, seller: req.seller.id, sellerName: req.seller.sellerShop });
    return res.status(201).json({ product });
});

router.put("/products/:id", async (req, res) => {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid product ID." });
    const fields = productFields(req.body);
    if (!fields || typeof req.body.isActive !== "boolean") return res.status(400).json({ message: "Enter valid listing details." });
    const product = await Product.findOneAndUpdate(
        { _id: req.params.id, seller: req.seller.id },
        { $set: { ...fields, isActive: req.body.isActive } },
        { returnDocument: "after", runValidators: true }
    );
    if (!product) return res.status(404).json({ message: "Listing not found." });
    return res.json({ product });
});

module.exports = router;
