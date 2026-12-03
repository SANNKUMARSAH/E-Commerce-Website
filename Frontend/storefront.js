const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const catalog = document.querySelector("#catalog");
const status = document.querySelector("#catalog-status");
const filters = document.querySelector("#catalog-filters");
const category = document.querySelector("#category");
const search = document.querySelector("#search");
const sort = document.querySelector("#sort");
const stock = document.querySelector("#in-stock");
const cartStatus = document.querySelector("#cart-status");
const account = document.querySelector("[data-account]");
const token = localStorage.getItem("token");
let products = [];

try {
  const user = JSON.parse(localStorage.getItem("user"));
  if (token && user) {
    account.textContent = user.role === "admin" ? "Admin" : "My account";
    account.href = user.role === "admin" ? "admin.html" : "orders.html";
  }
} catch { /* Show the sign-in link for an invalid stored session. */ }

async function request(path, options) {
  const response = await fetch(window.API_BASE + path, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) throw new Error(body.message || "The shop is unavailable. Please try again.");
  return body;
}

async function addToCart(product, button) {
  if (!token) {
    location.href = "login.html";
    return;
  }
  button.disabled = true;
  try {
    await request("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ productId: product._id, quantity: 1 })
    });
    cartStatus.textContent = product.name + " added to cart.";
  } catch (error) {
    cartStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

function card(product) {
  const article = document.createElement("article");
  article.className = "product-card";
  const link = document.createElement("a");
  link.className = "product-picture";
  link.href = "product-details.html?" + new URLSearchParams({ id: product._id });
  const image = document.createElement("img");
  image.loading = "lazy";
  image.alt = product.name;
  image.src = product.image;
  link.append(image);

  const info = document.createElement("div");
  info.className = "product-info";
  const label = document.createElement("p");
  label.className = "category-label";
  label.textContent = product.sellerName ? product.category + " · " + product.sellerName : product.category;
  const heading = document.createElement("h3");
  const title = document.createElement("a");
  title.href = link.href;
  title.textContent = product.name;
  heading.append(title);
  const prices = document.createElement("p");
  prices.className = "prices";
  const price = document.createElement("strong");
  price.textContent = money.format(product.price);
  prices.append(price);
  if (product.oldPrice > product.price) {
    const old = document.createElement("s");
    old.textContent = money.format(product.oldPrice);
    prices.append(old);
  }
  info.append(label, heading, prices);
  if (filters) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.disabled = product.stock < 1;
    button.textContent = button.disabled ? "Out of stock" : "Add to cart";
    button.setAttribute("aria-label", button.disabled ? product.name + " is out of stock" : "Add " + product.name + " to cart");
    button.addEventListener("click", () => addToCart(product, button));
    info.append(button);
  }
  article.append(link, info);
  return article;
}

function render() {
  let shown = products;
  if (filters) {
    const query = search.value.trim().toLowerCase();
    shown = products.filter(product =>
      (!category.value || product.category === category.value) &&
      (!stock.checked || product.stock > 0) &&
      [product.name, product.brand, product.category].join(" ").toLowerCase().includes(query));
    if (sort.value) shown.sort((a, b) => sort.value === "low" ? a.price - b.price : b.price - a.price);
  } else {
    shown = products.slice(0, Number(catalog.dataset.limit));
  }

  catalog.replaceChildren(...shown.map(card));
  status.textContent = shown.length === 0 ? "No products found." :
    filters ? shown.length + (shown.length === 1 ? " product" : " products") : "";
}

async function loadProducts() {
  try {
    const data = await request("/api/products");
    products = data.products;
    if (!Array.isArray(products)) throw new Error("The catalog could not be loaded.");
    if (filters) {
      const categories = [...new Set(products.map(product => product.category))].sort();
      category.append(...categories.map(name => new Option(name, name)));
      const params = new URLSearchParams(location.search);
      const selected = params.get("category");
      if (categories.includes(selected)) category.value = selected;
      search.value = params.get("q") || "";
      filters.addEventListener("input", render);
      filters.addEventListener("submit", event => event.preventDefault());
    }
    render();
  } catch (error) {
    status.textContent = error.message;
  }
}
loadProducts();
