const products = [
  { id: "tomato", name: "Vine tomatoes", size: "500 g", price: 42, oldPrice: 55, category: "produce", emoji: "🍅", bg: "#f6e2d9", tag: "Picked today" },
  { id: "banana", name: "Golden bananas", size: "6 pieces", price: 36, category: "produce", emoji: "🍌", bg: "#f7edc9", tag: "Farm fresh" },
  { id: "spinach", name: "Baby spinach", size: "200 g", price: 32, category: "produce", emoji: "🥬", bg: "#e4eed9" },
  { id: "avocado", name: "Ripe avocados", size: "2 pieces", price: 78, category: "produce", emoji: "🥑", bg: "#e4edd8", tag: "Ready to eat" },
  { id: "milk", name: "Farm milk", size: "1 litre", price: 62, category: "dairy", emoji: "🥛", bg: "#e7edf3" },
  { id: "eggs", name: "Free-range eggs", size: "6 pieces", price: 74, category: "dairy", emoji: "🥚", bg: "#f2eadc", tag: "Neighbourhood pick" },
  { id: "yogurt", name: "Creamy yogurt", size: "400 g", price: 58, category: "dairy", emoji: "🥣", bg: "#f1e8db" },
  { id: "bread", name: "Sourdough loaf", size: "1 loaf", price: 89, category: "pantry", emoji: "🍞", bg: "#f1e4ce", tag: "Baked this morning" },
  { id: "pasta", name: "Everyday pasta", size: "500 g", price: 49, category: "pantry", emoji: "🍝", bg: "#eee6d4" },
  { id: "honey", name: "Wildflower honey", size: "250 g", price: 145, category: "pantry", emoji: "🍯", bg: "#f6e5bb" },
  { id: "chips", name: "Sea salt crisps", size: "90 g", price: 35, category: "snacks", emoji: "🥔", bg: "#f1e8d2", tag: "Crunch time" },
  { id: "chocolate", name: "Dark chocolate", size: "100 g", price: 99, category: "snacks", emoji: "🍫", bg: "#eadfda" },
  { id: "juice", name: "Orange juice", size: "1 litre", price: 110, category: "drinks", emoji: "🍊", bg: "#f6e5c4" },
  { id: "coffee", name: "House blend coffee", size: "200 g", price: 185, category: "drinks", emoji: "☕", bg: "#e8dfd6" },
  { id: "strawberry", name: "Sweet strawberries", size: "250 g", price: 115, oldPrice: 139, category: "produce", emoji: "🍓", bg: "#f4dfe0", tag: "Seasonal" },
  { id: "sparkling", name: "Lime sparkling water", size: "750 ml", price: 65, category: "drinks", emoji: "🫧", bg: "#deeee8" }
];

const departments = [
  { id: "produce", name: "Fruit & veg", icon: "🥑", color: "#e5eedc" },
  { id: "pantry", name: "Pantry staples", icon: "🍞", color: "#f1e6d6" },
  { id: "dairy", name: "Dairy & eggs", icon: "🥚", color: "#e4ebf1" },
  { id: "snacks", name: "Snack time", icon: "🍫", color: "#f2e2df" },
  { id: "drinks", name: "Drinks", icon: "🍊", color: "#f5ebcc" },
  { id: "offers", name: "Good deals", icon: "✳️", color: "#e6e9d8" }
];

const names = Object.fromEntries(departments.map((item) => [item.id, item.name]));
const app = document.querySelector("#app");
const modalRoot = document.querySelector("#modal-root");
const toast = document.querySelector("#toast");
const cartKey = "pepto-cart-v1";
const locationKey = "pepto-location-v1";
const accountKey = "pepto-account-v1";
const ordersKey = "pepto-orders-v1";
let cart = readCart();
let account = emptyAccount();
let orders = [];
let accountReady = false;
let toastTimer;

function emptyAccount() {
  return { profile: { name: "", email: "", phone: "" }, addresses: [], favorites: [] };
}

function usesBrowserStorage() {
  return window.PEPTO_CONFIG && window.PEPTO_CONFIG.storage === "browser";
}

function storageDescription() {
  return usesBrowserStorage() ? "this browser's local storage" : "SQLite on this computer";
}

function readBrowserData(key, fallback, isValid) {
  const saved = localStorage.getItem(key);
  if (!saved) return fallback;

  let value;
  try {
    value = JSON.parse(saved);
  } catch (error) {
    throw new Error("Saved Pepto account data is not valid JSON.", { cause: error });
  }
  if (!isValid(value)) throw new Error("Saved Pepto account data has an invalid shape.");
  return value;
}

function isStoredOrders(value) {
  return Array.isArray(value) && value.every((order) =>
    order && typeof order.id === "string" && Array.isArray(order.items)
  );
}

function readCart() {
  const saved = localStorage.getItem(cartKey);
  if (!saved) return {};
  const parsed = JSON.parse(saved);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Saved Pepto basket data is not valid.");
  }
  for (const [id, quantity] of Object.entries(parsed)) {
    if (!products.some((product) => product.id === id) || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error("Saved Pepto basket contains an invalid item.");
    }
  }
  return parsed;
}

function saveCart() {
  localStorage.setItem(cartKey, JSON.stringify(cart));
  updateBasketCount();
}

function browserApiRequest(url, method, body) {
  if (url === "/api/account" && method === "GET") {
    return readBrowserData(accountKey, emptyAccount(), (value) =>
      value && typeof value === "object" && value.profile && Array.isArray(value.addresses) && Array.isArray(value.favorites)
    );
  }
  if (url === "/api/account" && method === "PUT") {
    if (!body || typeof body !== "object" || !body.profile || !Array.isArray(body.addresses) || !Array.isArray(body.favorites)) {
      throw new Error("Account data is invalid.");
    }
    localStorage.setItem(accountKey, JSON.stringify(body));
    return body;
  }
  if (url === "/api/account" && method === "DELETE") {
    localStorage.removeItem(accountKey);
    localStorage.removeItem(ordersKey);
    return { ok: true };
  }
  if (url === "/api/orders" && method === "GET") {
    return readBrowserData(ordersKey, [], isStoredOrders);
  }
  if (url === "/api/orders" && method === "POST") {
    if (!body || typeof body.address !== "string" || !body.address.trim() || !Array.isArray(body.items) || !body.items.length) {
      throw new Error("Order details are invalid.");
    }
    const seen = new Set();
    const items = body.items.map((item) => {
      const product = item && products.find((entry) => entry.id === item.id);
      if (!product || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 || seen.has(item.id)) {
        throw new Error("Order items are invalid.");
      }
      seen.add(item.id);
      return { id: product.id, quantity: item.quantity, price: product.price };
    });
    const randomId = window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `${Math.random().toString(36).slice(2)}-${Date.now()}`;
    const order = {
      id: `PPT-${randomId.slice(0, 8).toUpperCase()}`,
      createdAt: new Date().toISOString(),
      address: body.address.trim(),
      items,
      total: items.reduce((total, item) => total + item.price * item.quantity, 0)
    };
    const savedOrders = readBrowserData(ordersKey, [], isStoredOrders);
    localStorage.setItem(ordersKey, JSON.stringify([order, ...savedOrders]));
    return order;
  }
  throw new Error(`Unsupported Pepto browser-storage request: ${method} ${url}`);
}

async function apiRequest(url, options = {}) {
  const method = options.method || "GET";
  if (usesBrowserStorage()) return browserApiRequest(url, method, options.body);

  const headers = { Accept: "application/json" };
  const request = { method, headers };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    request.body = JSON.stringify(options.body);
  }
  const response = await fetch(url, request);
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error("The Pepto backend returned an invalid response.", { cause: error });
  }
  if (!response.ok) throw new Error(result.error || `The Pepto backend returned ${response.status}.`);
  return result;
}

async function saveAccount(nextAccount = account) {
  return apiRequest("/api/account", { method: "PUT", body: nextAccount });
}

async function updateAccount(nextAccount, successMessage) {
  const previous = account;
  try {
    account = await saveAccount(nextAccount);
    renderRoute();
    showToast(successMessage);
  } catch (error) {
    account = previous;
    console.error("Could not save Pepto account data.", error);
    renderRoute();
    showToast(usesBrowserStorage()
      ? "Couldn't save account data in this browser."
      : "Couldn't save account data. Check that the local backend is running.");
  }
}

async function loadAccountData() {
  const [loadedAccount, loadedOrders] = await Promise.all([
    apiRequest("/api/account"),
    apiRequest("/api/orders")
  ]);
  account = loadedAccount;
  orders = loadedOrders;
  accountReady = true;
  updateBasketCount();
  renderRoute();
}

function renderBackendError(error) {
  accountReady = false;
  const title = usesBrowserStorage() ? "Pepto couldn't load this browser's saved data" : "Pepto's local backend isn't ready";
  const instruction = usesBrowserStorage()
    ? "Check that browser storage is enabled, then try again."
    : "Start the server with <code>npm start</code>, then try again.";
  app.innerHTML = `<div class="page-shell"><div class="empty-state"><div class="empty-emoji" aria-hidden="true">⚠️</div><h1 class="page-title">${title}</h1><p>${escapeHTML(error.message)} ${instruction}</p><button class="button-primary" type="button" data-action="retry-backend">Retry connection</button></div></div>`;
}

function isFavorite(id) {
  return account.favorites.includes(id);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function money(amount) {
  return `₹${amount}`;
}

function cartCount() {
  return Object.values(cart).reduce((total, quantity) => total + quantity, 0);
}

function cartItems() {
  return Object.entries(cart)
    .map(([id, quantity]) => ({ product: products.find((item) => item.id === id), quantity }))
    .filter((entry) => entry.product);
}

function cartTotal() {
  return cartItems().reduce((total, entry) => total + entry.product.price * entry.quantity, 0);
}

function updateBasketCount() {
  document.querySelector("#basket-count").textContent = cartCount();
}

function setRoute(route) {
  if (location.hash === route) renderRoute();
  else location.hash = route;
}

function productCard(product, index) {
  const quantity = cart[product.id] || 0;
  const favorite = isFavorite(product.id);
  return `<article class="product-card" style="animation-delay:${Math.min(index, 8) * 35}ms">
    <a class="product-visual" href="#/product/${product.id}" style="--product-bg:${product.bg}" aria-label="View ${escapeHTML(product.name)}">
      ${product.tag ? `<span class="product-tag">${escapeHTML(product.tag)}</span>` : ""}
      <span class="product-emoji" aria-hidden="true">${product.emoji}</span>
    </a>
    <div class="product-info">
      <div class="product-title-row"><h3><a href="#/product/${product.id}">${escapeHTML(product.name)}</a></h3><button class="favorite-toggle${favorite ? " is-favorite" : ""}" type="button" data-action="toggle-favorite" data-id="${product.id}" aria-label="${favorite ? "Remove from" : "Add to"} favorites" aria-pressed="${favorite}">${favorite ? "♥" : "♡"}</button></div>
      <p class="product-size">${escapeHTML(product.size)}</p>
      <div class="product-bottom">
        <span class="product-price">${money(product.price)}${product.oldPrice ? `<span class="product-old-price">${money(product.oldPrice)}</span>` : ""}</span>
        ${quantity
          ? `<span class="qty-control"><button type="button" data-action="decrease" data-id="${product.id}" aria-label="Remove one ${escapeHTML(product.name)}">−</button><span>${quantity}</span><button type="button" data-action="increase" data-id="${product.id}" aria-label="Add one ${escapeHTML(product.name)}">+</button></span>`
          : `<button class="add-button" type="button" data-action="add" data-id="${product.id}">Add +</button>`}
      </div>
    </div>
  </article>`;
}

function productGrid(list) {
  if (!list.length) {
    return `<div class="empty-state"><div class="empty-emoji" aria-hidden="true">🔎</div><h2>Nothing on this shelf yet</h2><p>Try another search or browse a department.</p><a class="button-primary" href="#/">Explore Pepto</a></div>`;
  }
  return `<div class="product-grid">${list.map(productCard).join("")}</div>`;
}

function sectionHeading(title, subtitle, link = "#/category/produce", linkText = "Browse all →") {
  return `<div class="section-heading"><div><h2>${title}</h2><p>${subtitle}</p></div><a class="text-link" href="${link}">${linkText}</a></div>`;
}

function renderHome() {
  const categories = departments.map((department) => {
    const route = department.id === "offers" ? "#/offers" : `#/category/${department.id}`;
    return `<a class="category-tile" href="${route}" style="--tile-color:${department.color}"><span class="tile-icon" aria-hidden="true">${department.icon}</span><strong>${department.name}</strong><span class="tile-arrow" aria-hidden="true">↗</span></a>`;
  }).join("");
  app.innerHTML = `<div class="page-shell">
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">A little closer to home</p>
        <h1>Good days start with <em>good things.</em></h1>
        <p>Your everyday favourites, thoughtful finds and fresh picks — gathered for your neighbourhood.</p>
        <a class="button-primary" href="#/category/produce">Explore the shelves <span aria-hidden="true">→</span></a>
      </div>
      <div class="hero-art" aria-hidden="true"><div class="sun-disc"></div><div class="market-bag"><span>✳</span></div><div class="orbit-label">Little things<br>for every day</div><div class="hero-leaf">✳</div></div>
    </section>
    <section>${sectionHeading("Aisles for every day", "Fresh finds and familiar favourites, all in one place.", "#/offers", "See this week's picks →")}<div class="category-grid">${categories}</div></section>
    <div class="feature-strip"><p>Thoughtful picks.<br><span>Easy little moments.</span><small>Explore the things that make an ordinary day feel good.</small></p><a class="button-secondary" href="#/category/pantry">See what's in store <span aria-hidden="true">→</span></a></div>
    <section class="product-section">${sectionHeading("The neighbourhood favourites", "A few things people are reaching for today.", "#/category/produce")} ${productGrid(products.slice(0, 8))}</section>
  </div>`;
}

function renderCategory(category) {
  const title = names[category];
  if (!title) return renderNotFound();
  const list = products.filter((product) => product.category === category);
  app.innerHTML = `<div class="page-shell"><p class="breadcrumb"><a href="#/">Home</a>　/　${escapeHTML(title)}</p>
    <div class="listing-header"><div><h1 class="page-title">${escapeHTML(title)}</h1><p>Good everyday picks, chosen for your neighbourhood.</p></div><span class="text-link">${list.length} things to explore</span></div>
    <section class="product-section">${productGrid(list)}</section>
  </div>`;
}

function renderSearch(query) {
  const normalized = query.trim().toLocaleLowerCase();
  const list = products.filter((product) => `${product.name} ${product.size} ${names[product.category]}`.toLocaleLowerCase().includes(normalized));
  app.innerHTML = `<div class="page-shell"><p class="breadcrumb"><a href="#/">Home</a>　/　Search</p>
    <div class="listing-header"><div><h1 class="page-title">Results for “${escapeHTML(query)}”</h1><p>Search our neighbourhood shelves.</p></div></div>
    <section class="product-section">${productGrid(list)}</section>
  </div>`;
}

function renderProduct(id) {
  const product = products.find((item) => item.id === id);
  if (!product) return renderNotFound();
  const quantity = cart[product.id] || 0;
  const related = products.filter((item) => item.category === product.category && item.id !== product.id).slice(0, 4);
  app.innerHTML = `<div class="page-shell">
    <p class="breadcrumb"><a href="#/">Home</a>　/　<a href="#/category/${product.category}">${escapeHTML(names[product.category])}</a>　/　${escapeHTML(product.name)}</p>
    <section class="product-detail">
      <div class="product-detail-art" style="--product-bg:${product.bg}"><span aria-hidden="true">${product.emoji}</span></div>
      <div class="product-detail-copy"><p class="eyebrow">${escapeHTML(names[product.category])}</p><div class="product-detail-title"><h1 class="page-title">${escapeHTML(product.name)}</h1><button class="favorite-toggle${isFavorite(product.id) ? " is-favorite" : ""}" type="button" data-action="toggle-favorite" data-id="${product.id}" aria-label="${isFavorite(product.id) ? "Remove from" : "Add to"} favorites" aria-pressed="${isFavorite(product.id)}">${isFavorite(product.id) ? "♥" : "♡"}</button></div><p class="detail-size">${escapeHTML(product.size)}</p><p class="detail-description">A thoughtful everyday pick for your kitchen. Product information and availability are examples for this Pepto demo.</p>
        <p class="detail-price">${money(product.price)}${product.oldPrice ? `<span class="product-old-price">${money(product.oldPrice)}</span>` : ""}</p>
        ${quantity
          ? `<span class="qty-control"><button type="button" data-action="decrease" data-id="${product.id}" aria-label="Remove one ${escapeHTML(product.name)}">−</button><span>${quantity} in your bag</span><button type="button" data-action="increase" data-id="${product.id}" aria-label="Add one ${escapeHTML(product.name)}">+</button></span>`
          : `<button class="button-primary" type="button" data-action="add" data-id="${product.id}">Add to your bag <span aria-hidden="true">+</span></button>`}
      </div>
    </section>
    <section class="product-section">${sectionHeading("More from this aisle", "A few more good things to explore.", `#/category/${product.category}`, "Browse aisle →")}${productGrid(related)}</section>
  </div>`;
}

function renderCart() {
  const entries = cartItems();
  if (!entries.length) {
    app.innerHTML = `<div class="page-shell"><div class="empty-state"><div class="empty-emoji" aria-hidden="true">🧺</div><h2>Your bag is taking a breather</h2><p>Add something good and it will show up here.</p><a class="button-primary" href="#/">Find your favourites <span aria-hidden="true">→</span></a></div></div>`;
    return;
  }
  const rows = entries.map(({ product, quantity }) => `<article class="cart-row">
    <div class="cart-row-visual" style="--product-bg:${product.bg}" aria-hidden="true">${product.emoji}</div>
    <div><h3>${escapeHTML(product.name)}</h3><p>${escapeHTML(product.size)} · ${money(product.price)} each</p></div>
    <span class="qty-control"><button type="button" data-action="decrease" data-id="${product.id}" aria-label="Remove one ${escapeHTML(product.name)}">−</button><span>${quantity}</span><button type="button" data-action="increase" data-id="${product.id}" aria-label="Add one ${escapeHTML(product.name)}">+</button></span>
  </article>`).join("");
  const total = cartTotal();
  app.innerHTML = `<div class="page-shell cart-layout"><section><p class="breadcrumb"><a href="#/">Home</a>　/　Your bag</p><h1 class="page-title">Your bag <span class="muted-count">(${cartCount()})</span></h1><div class="cart-list">${rows}</div><a class="text-link" href="#/">← Keep exploring</a></section>
    <aside class="cart-summary"><h2>A little summary</h2><div class="summary-line"><span>Items (${cartCount()})</span><span>${money(total)}</span></div><div class="summary-line"><span>Delivery</span><span>Shown at checkout</span></div><div class="summary-line total"><span>Subtotal</span><span>${money(total)}</span></div><button class="button-primary" type="button" data-route="#/checkout">Continue to details <span aria-hidden="true">→</span></button><p class="fine-print">This is a demo storefront. No payment is collected and no real order is placed.</p></aside>
  </div>`;
}

function renderCheckout() {
  if (!cartCount()) {
    setRoute("#/cart");
    return;
  }
  const primaryAddress = account.addresses.find((address) => address.isDefault);
  const addressOptions = account.addresses.map((address) => `<option value="${escapeHTML(address.id)}">${escapeHTML(address.label)} — ${escapeHTML(address.address)}</option>`).join("");
  app.innerHTML = `<div class="page-shell checkout-layout"><p class="breadcrumb"><a href="#/">Home</a>　/　<a href="#/cart">Your bag</a>　/　Delivery details</p><h1 class="page-title">Where should we bring the good things?</h1>
    <form class="checkout-form" id="checkout-form">
      <h2>Delivery details</h2>
      <div class="form-grid">
        <div class="field"><label for="customer-name">Your name</label><input id="customer-name" name="name" autocomplete="name" value="${escapeHTML(account.profile.name)}" required></div>
        <div class="field"><label for="customer-phone">Phone number</label><input id="customer-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" pattern="[0-9]{8,18}" value="${escapeHTML(account.profile.phone)}" required></div>
        ${account.addresses.length ? `<div class="field full"><label for="saved-address-select">Choose a saved address</label><select class="field-select" id="saved-address-select"><option value="">Enter a different address</option>${addressOptions}</select></div>` : ""}
        <div class="field full"><label for="customer-address">Delivery address</label><textarea id="customer-address" name="address" autocomplete="street-address" required>${escapeHTML(primaryAddress ? primaryAddress.address : "")}</textarea></div>
      </div>
      <label class="save-address-option"><input type="checkbox" name="saveAddress"> Save this address to my local Pepto profile</label>
      <div class="summary-line total"><span>Demo order total</span><span>${money(cartTotal())}</span></div>
      <button class="button-primary" type="submit">Place demo order <span aria-hidden="true">→</span></button>
      <p class="fine-print">Demo only: profile and order history are stored in ${escapeHTML(storageDescription())}. Nothing is sent to an external server; no payment is taken or delivery arranged. Clear saved data from Account → Settings.</p>
    </form>
  </div>`;
  const savedAddressSelect = document.querySelector("#saved-address-select");
  if (savedAddressSelect) {
    savedAddressSelect.addEventListener("change", () => {
      const selected = account.addresses.find((address) => address.id === savedAddressSelect.value);
      document.querySelector("#customer-address").value = selected ? selected.address : "";
    });
  }
}

function accountHeader(title, active) {
  const links = [
    ["profile", "#/account", "Profile"],
    ["orders", "#/account/orders", "Past orders"],
    ["addresses", "#/account/addresses", "Addresses"],
    ["favorites", "#/account/favorites", "Favorites"],
    ["settings", "#/account/settings", "Settings"]
  ];
  return `<p class="breadcrumb"><a href="#/">Home</a>　/　Your Pepto account</p><h1 class="page-title">${title}</h1><nav class="account-nav" aria-label="Account sections">${links.map(([id, href, label]) => `<a href="${href}"${id === active ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>`;
}

function orderDate(value) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function orderCard(order) {
  const count = order.items.reduce((total, item) => total + item.quantity, 0);
  return `<article class="order-card">
    <div class="order-card-top"><div><p class="order-reference">Order ${escapeHTML(order.id)}</p><p class="order-date">${escapeHTML(orderDate(order.createdAt))}</p></div><span class="demo-status">Demo checkout</span></div>
    <div class="order-card-bottom"><span>${count} ${count === 1 ? "item" : "items"} · ${money(order.total)}</span><div><a class="button-secondary" href="#/account/orders/${encodeURIComponent(order.id)}">Details</a><button class="button-primary" type="button" data-action="reorder" data-id="${escapeHTML(order.id)}">Add again</button></div></div>
  </article>`;
}

function renderAccount() {
  const recentOrders = orders.slice(0, 2);
  app.innerHTML = `<div class="page-shell info-page account-page">${accountHeader("Your profile", "profile")}
    <div class="account-overview">
      <section class="info-card"><h2>Your details</h2><p>Saved in ${escapeHTML(storageDescription())}. Pepto has no sign-in service in this demo.</p>
        <form id="profile-form" class="profile-form">
          <div class="field"><label for="profile-name">Name</label><input id="profile-name" name="name" autocomplete="name" value="${escapeHTML(account.profile.name)}" required></div>
          <div class="field"><label for="profile-email">Email</label><input id="profile-email" name="email" type="email" autocomplete="email" value="${escapeHTML(account.profile.email)}"></div>
          <div class="field"><label for="profile-phone">Phone</label><input id="profile-phone" name="phone" type="tel" inputmode="tel" pattern="[0-9]{8,18}" value="${escapeHTML(account.profile.phone)}"></div>
          <button class="button-primary" type="submit">Save profile</button>
        </form>
      </section>
      <aside class="account-stats"><div><strong>${orders.length}</strong><span>demo orders</span></div><div><strong>${account.addresses.length}</strong><span>saved addresses</span></div><div><strong>${account.favorites.length}</strong><span>favorites</span></div></aside>
    </div>
    <section class="account-section"><div class="section-heading"><div><h2>Saved addresses</h2><p>Choose an address for your next demo checkout.</p></div><a class="text-link" href="#/account/addresses">Manage →</a></div>
      ${account.addresses.length ? `<div class="address-card"><strong>${escapeHTML((account.addresses.find((address) => address.isDefault) || account.addresses[0]).label)}</strong><p>${escapeHTML((account.addresses.find((address) => address.isDefault) || account.addresses[0]).address)}</p></div>` : `<p class="muted-copy">No saved addresses yet. Add one to speed up your next checkout.</p>`}
    </section>
    <section class="account-section"><div class="section-heading"><div><h2>Recent orders</h2><p>Review or add items from a previous demo order.</p></div><a class="text-link" href="#/account/orders">All orders →</a></div>
      ${recentOrders.length ? recentOrders.map(orderCard).join("") : `<div class="empty-state compact-empty"><div class="empty-emoji" aria-hidden="true">🧾</div><h2>No orders just yet</h2><p>Your demo checkouts will appear here.</p><a class="button-primary" href="#/">Browse the shelves</a></div>`}
    </section>
  </div>`;
}

function renderOrders() {
  app.innerHTML = `<div class="page-shell info-page account-page">${accountHeader("Past orders", "orders")}<p class="account-note">These are local demo checkouts, not real deliveries.</p>
    ${orders.length ? orders.map(orderCard).join("") : `<div class="empty-state compact-empty"><div class="empty-emoji" aria-hidden="true">🧾</div><h2>No orders just yet</h2><p>Once you complete a demo checkout, its summary will be stored in ${escapeHTML(storageDescription())}.</p><a class="button-primary" href="#/">Explore Pepto</a></div>`}
  </div>`;
}

function renderOrderDetails(id) {
  const order = orders.find((item) => item.id === decodeURIComponent(id));
  if (!order) return renderNotFound();
  const rows = order.items.map((item) => {
    const product = products.find((entry) => entry.id === item.id);
    return `<div class="order-line"><span>${escapeHTML(product.name)} × ${item.quantity}</span><span>${money(item.price * item.quantity)}</span></div>`;
  }).join("");
  app.innerHTML = `<div class="page-shell info-page account-page">${accountHeader("Order details", "orders")}
    <article class="info-card order-detail-card"><div class="order-card-top"><div><p class="order-reference">Order ${escapeHTML(order.id)}</p><p class="order-date">${escapeHTML(orderDate(order.createdAt))}</p></div><span class="demo-status">Demo checkout complete</span></div>
      <p class="order-explainer">This is an order-history example only. No store received this order and no delivery is scheduled.</p>
      <div class="order-lines">${rows}</div><div class="order-line order-total"><strong>Total</strong><strong>${money(order.total)}</strong></div>
      <div class="address-card"><strong>Delivery address saved with this order</strong><p>${escapeHTML(order.address)}</p></div>
      <button class="button-primary" type="button" data-action="reorder" data-id="${escapeHTML(order.id)}">Add these items again →</button>
    </article>
  </div>`;
}

function renderAddresses() {
  const cards = account.addresses.map((address) => `<article class="address-card saved-address-card">
    <div><strong>${escapeHTML(address.label)}${address.isDefault ? ' <span class="default-badge">Default</span>' : ""}</strong><p>${escapeHTML(address.address)}</p></div>
    <div class="address-actions">${address.isDefault ? "" : `<button class="button-secondary" type="button" data-action="default-address" data-id="${escapeHTML(address.id)}">Make default</button>`}<button class="button-secondary remove-button" type="button" data-action="remove-address" data-id="${escapeHTML(address.id)}">Remove</button></div>
  </article>`).join("");
  app.innerHTML = `<div class="page-shell info-page account-page">${accountHeader("Saved addresses", "addresses")}
    <p class="account-note">Addresses are stored in ${escapeHTML(storageDescription())} and can be removed at any time.</p>
    ${cards || `<div class="empty-state compact-empty"><div class="empty-emoji" aria-hidden="true">⌖</div><h2>No saved addresses</h2><p>Add an address for your next demo checkout.</p></div>`}
    <section class="info-card address-form-card"><h2>Add an address</h2><form id="address-form">
      <div class="field"><label for="address-label">Address label</label><input id="address-label" name="label" placeholder="Home, work..." required></div>
      <div class="field"><label for="address-text">Full address</label><textarea id="address-text" name="address" required></textarea></div>
      <label class="save-address-option"><input type="checkbox" name="isDefault"${account.addresses.some((address) => address.isDefault) ? "" : " checked"}> Make this my default address</label>
      <button class="button-primary" type="submit">Save address</button>
    </form></section>
  </div>`;
}

function renderFavorites() {
  const favorites = products.filter((product) => isFavorite(product.id));
  app.innerHTML = `<div class="page-shell info-page account-page">${accountHeader("Your favorites", "favorites")}<p class="account-note">Keep the everyday picks you love close by.</p>
    ${favorites.length ? productGrid(favorites) : `<div class="empty-state compact-empty"><div class="empty-emoji" aria-hidden="true">♡</div><h2>No favorites saved yet</h2><p>Tap the heart on a product to add it here.</p><a class="button-primary" href="#/">Find something good</a></div>`}
  </div>`;
}

function renderAccountSettings() {
  app.innerHTML = `<div class="page-shell info-page account-page">${accountHeader("Account settings", "settings")}
    <section class="info-card"><h2>Your local Pepto data</h2><p>Profile details, saved addresses, favorites, and demo orders are stored in ${escapeHTML(storageDescription())}. They are not synced to an account or sent to an external server.</p>
      <button class="button-secondary remove-button" type="button" data-action="confirm-clear-account">Clear profile and order history</button>
    </section>
  </div>`;
}

function showClearAccountDialog() {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-action="close-modal"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="clear-account-title">
    <button class="modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
    <h2 id="clear-account-title">Clear your Pepto account data?</h2><p>This removes your saved profile, addresses, favorites and demo order history from ${escapeHTML(storageDescription())}. Your shopping bag will stay as it is.</p>
    <form id="clear-account-form"><button class="button-primary remove-button" type="submit">Clear account data</button></form>
  </section></div>`;
}

function createId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function renderOffers() {
  app.innerHTML = `<div class="page-shell info-page"><p class="breadcrumb"><a href="#/">Home</a>　/　Good deals</p><h1 class="page-title">A few little extras</h1><p style="color:var(--muted);font-size:12px">Neighbourhood treats for your everyday list.</p>
    <article class="offer-card"><div><h2>Fresh start</h2><p>Save on a selection of seasonal produce.</p></div><button class="offer-code" type="button" data-action="copy-code" data-code="FRESH10">FRESH10 · Copy</button></article>
    <article class="offer-card"><div><h2>Pantry top-up</h2><p>A little something off pantry picks this week.</p></div><button class="offer-code" type="button" data-action="copy-code" data-code="PANTRY5">PANTRY5 · Copy</button></article>
    <article class="offer-card"><div><h2>Make it a picnic</h2><p>Good snacks and cool drinks for a sunny afternoon.</p></div><button class="button-primary" type="button" data-route="#/category/snacks">Browse snacks →</button></article>
  </div>`;
}

function renderHelp() {
  app.innerHTML = `<div class="page-shell info-page"><p class="breadcrumb"><a href="#/">Home</a>　/　Help</p><h1 class="page-title">A little help goes a long way</h1>
    <article class="info-card"><h2>How does Pepto work?</h2><p>Explore the departments, add what you like to your bag, and follow the demo checkout. This sample site does not connect to a store or delivery service.</p></article>
    <article class="info-card"><h2>Can I place a real order?</h2><p>No. Pepto is a demo storefront. It stores profile and demo order data in ${escapeHTML(storageDescription())}; it does not accept payment or arrange delivery.</p></article>
    <article class="info-card"><h2>How do I change my delivery area?</h2><p>Use “Choose your area” in the header to set a neighbourhood label for this browser.</p></article>
  </div>`;
}

function renderConfirmation() {
  const latestOrder = orders[0];
  app.innerHTML = `<div class="page-shell"><section class="confirmation"><div class="checkmark" aria-hidden="true">✓</div><h1>All set, neighbour!</h1><p>${latestOrder ? `Demo order ${escapeHTML(latestOrder.id)} has been saved in ${escapeHTML(storageDescription())}.` : "Your demo checkout is complete."} No real order was placed and no payment was taken.</p>${latestOrder ? `<a class="button-secondary" href="#/account/orders/${encodeURIComponent(latestOrder.id)}">View order details</a> ` : ""}<a class="button-primary" href="#/">Back to the shelves <span aria-hidden="true">→</span></a></section></div>`;
}

function renderNotFound() {
  app.innerHTML = `<div class="page-shell"><div class="empty-state"><div class="empty-emoji" aria-hidden="true">🧭</div><h2>That aisle isn't here</h2><p>Let's take you back to the neighbourhood shelves.</p><a class="button-primary" href="#/">Go to Pepto home</a></div></div>`;
}

function renderRoute() {
  const rawRoute = location.hash.slice(1) || "/";
  const aliases = { "/shop": "/category/pantry", "/products": "/category/produce", "/basket": "/cart", "/delivery": "/category/produce", "/profile": "/account", "/orders": "/account/orders", "/addresses": "/account/addresses", "/favorites": "/account/favorites" };
  if (aliases[rawRoute]) {
    setRoute(`#${aliases[rawRoute]}`);
    return;
  }
  const [path, searchString = ""] = rawRoute.split("?");
  if (path === "/") renderHome();
  else if (path.startsWith("/category/")) renderCategory(path.slice("/category/".length));
  else if (path.startsWith("/product/")) renderProduct(path.slice("/product/".length));
  else if (path === "/search") renderSearch(new URLSearchParams(searchString).get("q") || "");
  else if (path === "/cart") renderCart();
  else if (path === "/checkout") renderCheckout();
  else if (path === "/account") renderAccount();
  else if (path === "/account/orders") renderOrders();
  else if (path.startsWith("/account/orders/")) renderOrderDetails(path.slice("/account/orders/".length));
  else if (path === "/account/addresses") renderAddresses();
  else if (path === "/account/favorites") renderFavorites();
  else if (path === "/account/settings") renderAccountSettings();
  else if (path === "/offers") renderOffers();
  else if (path === "/help") renderHelp();
  else if (path === "/order-confirmation") renderConfirmation();
  else renderNotFound();
  document.title = `${pageTitle(path)} · Pepto`;
  app.focus({ preventScroll: true });
}

function pageTitle(path) {
  if (path === "/") return "Little things, delivered";
  if (path.startsWith("/category/")) return names[path.slice("/category/".length)] || "Shop";
  if (path.startsWith("/product/")) return products.find((product) => product.id === path.slice("/product/".length))?.name || "Product";
  if (path.startsWith("/account/orders/")) return "Order details";
  return ({
    "/cart": "Your bag", "/checkout": "Delivery details", "/account": "Your account",
    "/account/orders": "Past orders", "/account/addresses": "Saved addresses",
    "/account/favorites": "Favorites", "/account/settings": "Account settings",
    "/offers": "Good deals", "/help": "Help", "/order-confirmation": "Demo order"
  })[path] || "Search";
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2300);
}

function changeQuantity(id, amount) {
  const current = cart[id] || 0;
  const next = current + amount;
  if (next > 0) cart[id] = next;
  else delete cart[id];
  saveCart();
  renderRoute();
}

async function toggleFavorite(id) {
  const wasFavorite = isFavorite(id);
  const favorites = wasFavorite ? account.favorites.filter((item) => item !== id) : [...account.favorites, id];
  await updateAccount({ ...account, favorites }, wasFavorite ? "Removed from favorites" : "Added to favorites");
}

function reorder(id) {
  const order = orders.find((item) => item.id === id);
  if (!order) {
    console.error("Could not find the requested Pepto demo order.", id);
    showToast("That order could not be found");
    return;
  }
  for (const item of order.items) cart[item.id] = (cart[item.id] || 0) + item.quantity;
  saveCart();
  setRoute("#/cart");
  showToast("Previous items added to your bag");
}

function showLocationModal() {
  const current = localStorage.getItem(locationKey) || "";
  modalRoot.innerHTML = `<div class="modal-backdrop" data-action="close-modal"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="location-title">
    <button class="modal-close" type="button" data-action="close-modal" aria-label="Close">×</button>
    <h2 id="location-title">Where's your neighbourhood?</h2><p>Set an area label for this browser. Pepto is a demo and won't check delivery coverage.</p>
    <form id="location-form"><div class="field"><label for="location-input">Neighbourhood or postcode</label><input id="location-input" name="location" value="${escapeHTML(current)}" placeholder="e.g. Green Park" required></div><button class="button-primary" type="submit">Save area</button></form>
  </section></div>`;
  modalRoot.querySelector("#location-input").focus();
}

document.addEventListener("click", async (event) => {
  const routeLink = event.target.closest("[data-route]");
  if (routeLink) {
    setRoute(routeLink.dataset.route);
    return;
  }
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const { action, id } = control.dataset;
  if (action === "add" || action === "increase") changeQuantity(id, 1);
  else if (action === "decrease") changeQuantity(id, -1);
  else if (action === "toggle-favorite") await toggleFavorite(id);
  else if (action === "reorder") reorder(id);
  else if (action === "default-address") {
    if (!account.addresses.some((address) => address.id === id)) {
      console.error("Could not find the requested Pepto address.", id);
      showToast("That address could not be found");
      return;
    }
    const addresses = account.addresses.map((address) => ({ ...address, isDefault: address.id === id }));
    await updateAccount({ ...account, addresses }, "Default address updated");
  }
  else if (action === "remove-address") {
    const removed = account.addresses.find((address) => address.id === id);
    if (!removed) {
      console.error("Could not find the requested Pepto address.", id);
      showToast("That address could not be found");
      return;
    }
    const addresses = account.addresses.filter((address) => address.id !== id);
    if (removed.isDefault && addresses.length) addresses[0].isDefault = true;
    await updateAccount({ ...account, addresses }, "Address removed");
  }
  else if (action === "location") showLocationModal();
  else if (action === "confirm-clear-account") showClearAccountDialog();
  else if (action === "retry-backend") {
    try {
      await loadAccountData();
    } catch (error) {
      console.error("Could not connect to the Pepto backend.", error);
      renderBackendError(error);
    }
  }
  else if (action === "close-modal" && event.target === control) modalRoot.innerHTML = "";
  else if (action === "copy-code") {
    const code = control.dataset.code;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(code).then(() => showToast(`${code} copied`)).catch((error) => {
        console.error("Could not copy the offer code.", error);
        showToast(`Use code ${code} at checkout`);
      });
    } else {
      showToast(`Use code ${code} at checkout`);
    }
  }
});

document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (form.id === "search-form") {
    event.preventDefault();
    const query = form.querySelector("input").value.trim();
    if (query) setRoute(`#/search?q=${encodeURIComponent(query)}`);
    else showToast("Type a product name to search");
  } else if (form.id === "location-form") {
    event.preventDefault();
    const locationLabel = new FormData(form).get("location").toString().trim();
    if (!locationLabel) return;
    localStorage.setItem(locationKey, locationLabel);
    document.querySelector("#delivery-label").textContent = locationLabel;
    modalRoot.innerHTML = "";
    showToast("Neighbourhood saved in this browser");
  } else if (form.id === "checkout-form") {
    if (form.dataset.submitting === "true") return;
    event.preventDefault();
    const submitButton = form.querySelector('button[type="submit"]');
    form.dataset.submitting = "true";
    submitButton.disabled = true;
    const values = Object.fromEntries(new FormData(form).entries());
    const nextAccount = {
      ...account,
      profile: { ...account.profile, name: values.name.trim(), phone: values.phone.trim() }
    };
    if (values.saveAddress && !account.addresses.some((address) => address.address.toLocaleLowerCase() === values.address.trim().toLocaleLowerCase())) {
      const hasDefault = account.addresses.some((address) => address.isDefault);
      nextAccount.addresses = [
        ...account.addresses,
        { id: createId("address"), label: "Home", address: values.address.trim(), isDefault: !hasDefault }
      ];
    }
    try {
      account = await saveAccount(nextAccount);
      const order = await apiRequest("/api/orders", {
        method: "POST",
        body: { address: values.address.trim(), items: cartItems().map(({ product, quantity }) => ({ id: product.id, quantity })) }
      });
      orders = [order, ...orders];
      cart = {};
      saveCart();
      setRoute("#/order-confirmation");
      showToast(`Demo order ${order.id} saved in ${storageDescription()}`);
    } catch (error) {
      console.error("Could not complete the Pepto demo checkout.", error);
      showToast("Couldn't save this demo order. Your bag is still here.");
    } finally {
      if (form.isConnected) {
        delete form.dataset.submitting;
        submitButton.disabled = false;
      }
    }
  } else if (form.id === "profile-form") {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    await updateAccount({
      ...account,
      profile: { name: values.name.trim(), email: values.email.trim(), phone: values.phone.trim() }
    }, `Profile saved in ${storageDescription()}`);
  } else if (form.id === "address-form") {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const isDefault = Boolean(values.isDefault) || !account.addresses.some((address) => address.isDefault);
    const addresses = account.addresses.map((address) => ({ ...address, isDefault: isDefault ? false : address.isDefault }));
    addresses.push({ id: createId("address"), label: values.label.trim(), address: values.address.trim(), isDefault });
    await updateAccount({ ...account, addresses }, `Address saved in ${storageDescription()}`);
  } else if (form.id === "clear-account-form") {
    event.preventDefault();
    try {
      await apiRequest("/api/account", { method: "DELETE" });
      account = emptyAccount();
      orders = [];
      modalRoot.innerHTML = "";
      renderRoute();
      showToast(`Profile and order history cleared from ${storageDescription()}`);
    } catch (error) {
      console.error("Could not clear Pepto account data.", error);
      showToast(usesBrowserStorage()
        ? "Couldn't clear account data in this browser."
        : "Couldn't clear account data. Check that the local backend is running.");
    }
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modalRoot.childElementCount) modalRoot.innerHTML = "";
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    document.querySelector("#search-input").focus();
  }
});

window.addEventListener("hashchange", () => {
  if (accountReady) renderRoute();
});
const savedLocation = localStorage.getItem(locationKey);
if (savedLocation) document.querySelector("#delivery-label").textContent = savedLocation;
updateBasketCount();
app.innerHTML = `<div class="page-shell"><div class="empty-state"><div class="empty-emoji" aria-hidden="true">✳</div><h1 class="page-title">Warming up the Pepto shelves…</h1></div></div>`;
loadAccountData().catch((error) => {
  console.error("Could not load Pepto account data.", error);
  renderBackendError(error);
});
