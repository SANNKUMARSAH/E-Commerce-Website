# ShopEase

A full-stack storefront for electronics, computers and everyday gear. Customers can browse the catalog, save items to a wishlist, add products to their cart and track orders. Store admins manage the product catalog and advance orders through fulfillment.

## Run locally

Install Node.js 22 or later and connect to a MongoDB replica set (MongoDB Atlas also works). Order creation and cancellation use transactions so that order, cart and stock changes commit together.

```bash
cd Backend
npm ci
```

Create `Backend/.env` from [the example](Backend/.env.example), then configure `MONGO_URI`, `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Leave the payment variables empty for a cash-on-delivery demo.

```bash
npm run seed
npm start
```

Open [the storefront](http://localhost:5000). Register a customer, add a product, and place a cash-on-delivery order. Sign in with the seeded admin account and open [the admin order desk](http://localhost:5000/admin.html) to manage fulfillment.

## Store workflows

| Customer | Store admin |
| --- | --- |
| Search, filter and sort the live catalog | Add, update prices and stock, or archive products |
| Use cart and wishlist across sessions | Filter recent orders by status |
| Check out and see order history | Confirm, process, ship and mark orders delivered |
| Cancel eligible orders before shipment | View payment and fulfillment status |

Prices and stock are checked on the server at checkout. The server restores stock when an eligible order is cancelled. Orders with an online payment underway or already paid require support to handle cancellation and any refund.

## Marketplace seller workflow

A signed-in customer can apply from **Sell on ShopEase**. Approve the application from the admin order desk. The seller can then add, edit, and hide their own listings. Active listings appear in the catalog, and MongoDB stores seller ownership, applications, and stock. Checkout collects payment for the store. After collection, delivery, and the seven-day return window, the admin can record the external transfer reference for each seller. The seller workspace displays recorded settlements. Automated bank transfers, commissions, and seller onboarding with a payout provider require separate configuration and integration.

## Returns, refunds and shipping

- Customers can request a full-order return within seven days of delivery. Admins can approve, reject or mark a return received. Receiving a return restores the inventory once.
- A received return paid online can be refunded through Razorpay from the admin desk. Pending provider refunds can be checked from the same screen. Cash refunds are handled outside the app.
- Admins can attach a courier and AWB to an order. Customers see the courier, AWB and order status. Set `SHIPROCKET_API_TOKEN` to enable Shiprocket tracking lookups for shipments labeled Shiprocket. Booking shipments and printing courier labels are managed outside the app.

## Hosting

The root `render.yaml` defines one Node web service. Import the repository as a Render Blueprint and supply `MONGO_URI` at setup. Render generates `JWT_SECRET`. Deploy the repository as one Node web service. Build with `npm --prefix Backend ci --omit=dev` and start with `npm --prefix Backend start`. Express serves both the storefront and API. Configure the database and secrets in the host's environment, and run the seed command against the target database once. The service health endpoint is `/api/health`.

For a portfolio store with sample data, set `SHOP_DEMO_PAYMENTS=true` to show **Demo online payment**. It saves the order in MongoDB with payment status `Simulated` and does not collect payment details, call a gateway, or qualify for seller settlement. Keep this option disabled on a real store.

Razorpay is optional. Start with test credentials and verify a full payment in test mode before accepting money. Online payment is enabled at checkout only when server credentials are configured. Cash on delivery works with the payment settings left empty.

## Structure

- `Frontend/` — Storefront, customer pages, and admin order desk
- `Backend/` — Express API, MongoDB models, authentication and seed script

**Author** · Sanni Kumar
