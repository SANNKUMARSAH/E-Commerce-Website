# ShopEase | E-Commerce Website

ShopEase is a full-stack e-commerce project built with HTML, CSS, JavaScript, Node.js, Express, and MongoDB. It includes a product catalog, user accounts, a shopping cart, a wishlist, and order history.

## Live Preview

[Open ShopEase](https://shopease-original.onrender.com)

The hosted preview serves the original storefront. Run the backend locally to use the product API, sign in, manage your cart and wishlist, and place test orders.

## Features

- Browse products and view product details
- Search products and browse by category
- Register and sign in with JWT-based authentication
- Add products to a cart and manage quantities
- Save products to a wishlist
- Complete the checkout flow and view order history

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express |
| Database | MongoDB, Mongoose |
| Authentication | JSON Web Tokens, bcryptjs |

## Project Structure

```text
E-Commerce-Website/
├── Backend/    # Express API, routes, controllers, and MongoDB models
└── Fontend/    # Original storefront pages, styles, scripts, and images
```

## Run Locally

### 1. Clone the original project

```powershell
git clone --branch original-code https://github.com/SANNKUMARSAH/E-Commerce-Website.git
cd E-Commerce-Website
```

### 2. Set up the backend

Start MongoDB locally or use a MongoDB Atlas connection. Create a `.env` file inside `Backend/` with these settings:

```dotenv
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/shopease
JWT_SECRET=replace-with-a-long-random-secret
```

Keep `.env` private. Then install dependencies and start the API:

```powershell
cd Backend
npm ci
npm run dev
```

Check that the API responds at [http://localhost:5000/api/health](http://localhost:5000/api/health).

### 3. Open the storefront

Open `Fontend/index.html` with VS Code Live Server. Keep the backend running on port `5000` while using the storefront. The catalog displays products from the MongoDB database configured in `MONGO_URI`.

## Author

**Sanni Kumar** · [GitHub](https://github.com/SANNKUMARSAH) · [Portfolio](https://portfolio-6pgk.vercel.app/)
