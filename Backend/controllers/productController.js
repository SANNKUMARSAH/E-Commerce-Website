const Product = require("../models/Product");

// ==========================================
// CREATE PRODUCT
// ==========================================
const createProduct = async (req, res) => {
    try {
        const {
            name,
            category,
            price,
            oldPrice,
            discount,
            image,
            shortDescription,
            description,
            highlights,
            brand,
            color,
            warranty,
            rating,
            reviews,
            stock
        } = req.body;

        // Required fields
        if (
            !name ||
            !category ||
            price === undefined ||
            !image ||
            !shortDescription ||
            !description
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide all required product fields"
            });
        }

        const product = await Product.create({
            name,
            category,
            price,
            oldPrice: oldPrice !== undefined && oldPrice !== "" ? oldPrice : price,
            discount,
            image,
            shortDescription,
            description,
            highlights,
            brand,
            color,
            warranty,
            rating,
            reviews,
            stock
        });

        res.status(201).json({
            success: true,
            message: "Product created successfully",
            product
        });

    } catch (error) {
        console.error("Create Product Error:", error);

        res.status(500).json({
            success: false,
            message: "Server error",
            error: process.env.NODE_ENV === "production" ? undefined : error.message
        });
    }
};


// ==========================================
// GET ALL PRODUCTS
// ==========================================
const getProducts = async (req, res) => {
    try {
        const products = await Product.find({
            isActive: true
        }).sort({
            createdAt: -1
        });

        res.status(200).json({
            success: true,
            count: products.length,
            products
        });

    } catch (error) {
        console.error("Get Products Error:", error);

        res.status(500).json({
            success: false,
            message: "Server error",
            error: process.env.NODE_ENV === "production" ? undefined : error.message
        });
    }
};


// ==========================================
// GET SINGLE PRODUCT
// ==========================================
const getProductById = async (req, res) => {
    try {
        const product = await Product.findOne({ _id: req.params.id, isActive: true });

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        res.status(200).json({
            success: true,
            product
        });

    } catch (error) {
        console.error("Get Product Error:", error);

        res.status(500).json({
            success: false,
            message: "Invalid product ID",
            error: process.env.NODE_ENV === "production" ? undefined : error.message
        });
    }
};


// ==========================================
// UPDATE PRODUCT
// ==========================================
const updateProduct = async (req, res) => {
    try {
        const product = await Product.findByIdAndUpdate(
            req.params.id,
            req.body,
            {
                new: true,
                runValidators: true
            }
        );

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Product updated successfully",
            product
        });

    } catch (error) {
        console.error("Update Product Error:", error);

        res.status(500).json({
            success: false,
            message: "Invalid product ID or data",
            error: process.env.NODE_ENV === "production" ? undefined : error.message
        });
    }
};


// ==========================================
// DELETE PRODUCT
// ==========================================
const deleteProduct = async (req, res) => {
    try {
        // Soft delete: keeps old orders working
        const product = await Product.findByIdAndUpdate(
            req.params.id,
            { isActive: false },
            { new: true }
        );

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Product deleted successfully"
        });

    } catch (error) {
        console.error("Delete Product Error:", error);

        res.status(400).json({
            success: false,
            message: "Invalid product ID"
        });
    }
};


// ==========================================
// EXPORT
// ==========================================
module.exports = {
    createProduct,
    getProducts,
    getProductById,
    updateProduct,
    deleteProduct
};