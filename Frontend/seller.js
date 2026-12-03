const sellerToken = localStorage.getItem("token");
const notice = document.querySelector("#seller-message");
const application = document.querySelector("#application");
const inventory = document.querySelector("#inventory");
const listing = document.querySelector("#listing");
let editing = "";

async function sellerApi(path, options = {}) {
    const response = await fetch(window.API_BASE + "/api/seller" + path, {
        ...options,
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + sellerToken }
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Unable to process request.");
    return result;
}

function editListing(product) {
    editing = product?._id || "";
    listing.reset();
    for (const field of ["name", "category", "price", "stock", "image", "shortDescription", "description"]) {
        listing.elements.namedItem(field).value = product?.[field] ?? "";
    }
    listing.elements.namedItem("isActive").checked = product?.isActive ?? true;
    listing.elements.namedItem("isActive").disabled = !editing;
    listing.hidden = false;
    listing.elements.namedItem("name").focus();
}

async function loadListings() {
    const { products } = await sellerApi("/products");
    const rows = document.querySelector("#inventory-rows");
    rows.replaceChildren();
    if (!products.length) rows.textContent = "No listings yet.";
    const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
    for (const product of products) {
        const row = document.createElement("div");
        row.className = "seller-row";
        const name = document.createElement("strong");
        name.textContent = product.name;
        const detail = document.createElement("span");
        detail.textContent = rupees.format(product.price) + " · " + product.stock + " in stock · " + (product.isActive ? "Active" : "Hidden");
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "secondary";
        edit.textContent = "Edit";
        edit.addEventListener("click", () => editListing(product));
        row.append(name, detail, edit);
        rows.append(row);
    }
}

document.querySelector("#add-listing").addEventListener("click", () => editListing());
document.querySelector("#cancel-listing").addEventListener("click", () => { listing.hidden = true; });

async function submit(event, run) {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
        await run(new FormData(event.currentTarget));
    } catch (error) {
        notice.textContent = error.message;
    } finally {
        button.disabled = false;
    }
}

document.querySelector("#application-form").addEventListener("submit", event => submit(event, async fields => {
    await sellerApi("/apply", { method: "POST", body: JSON.stringify({ shopName: fields.get("shopName") }) });
    application.hidden = true;
    notice.textContent = "Application submitted. An administrator will review your shop.";
}));

listing.addEventListener("submit", event => submit(event, async fields => {
    const payload = Object.fromEntries(fields);
    payload.price = Number(payload.price);
    payload.stock = Number(payload.stock);
    payload.isActive = fields.has("isActive");
    await sellerApi(editing ? "/products/" + encodeURIComponent(editing) : "/products", {
        method: editing ? "PUT" : "POST", body: JSON.stringify(payload)
    });
    listing.hidden = true;
    notice.textContent = "Listing saved.";
    await loadListings();
}));

async function loadSettlements() {
    const panel = document.querySelector("#settlement-panel");
    const rows = document.querySelector("#settlement-rows");
    panel.hidden = false;
    try {
        const { settlements } = await sellerApi("/settlements");
        rows.replaceChildren();
        if (!settlements.length) rows.textContent = "No settlements recorded yet.";
        const format = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
        for (const item of settlements) {
            const row = document.createElement("p");
            row.textContent = format.format(item.amount) + " · " + item.reference + " · " +
                new Date(item.recordedAt).toLocaleDateString("en-IN");
            rows.append(row);
        }
    } catch (error) {
        rows.textContent = error.message;
    }
}

async function initSeller() {
    if (!sellerToken) {
        notice.textContent = "Sign in with a ShopEase account to manage a shop.";
        document.querySelector("#seller-login").hidden = false;
        return;
    }
    try {
        const { user } = await sellerApi("/profile");
        if (user.role === "seller") {
            inventory.hidden = false;
            notice.textContent = user.sellerShop;
            await Promise.all([loadListings(), loadSettlements()]);
        } else if (user.sellerApplication === "pending") {
            notice.textContent = "Your application is awaiting administrator approval.";
        } else if (user.role === "admin") {
            notice.textContent = "Use the admin order desk to review seller applications.";
        } else {
            application.hidden = false;
            notice.textContent = "";
        }
    } catch (error) {
        notice.textContent = error.message;
        document.querySelector("#seller-login").hidden = false;
    }
}

initSeller();
