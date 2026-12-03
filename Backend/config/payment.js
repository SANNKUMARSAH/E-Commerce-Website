function demoPaymentEnabled() {
    return process.env.SHOP_DEMO_PAYMENTS === "true" ||
        (process.env.SHOP_DEMO_PAYMENTS !== "false" && process.env.NODE_ENV !== "production");
}

module.exports = { demoPaymentEnabled };
