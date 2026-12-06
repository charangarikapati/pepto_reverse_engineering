"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const host = "127.0.0.1";
const port = Number(process.env.PORT || 3000);
const dataDirectory = path.join(__dirname, "data");
const databasePath = path.join(dataDirectory, "pepto.sqlite");
const bodyLimit = 1024 * 1024;
const products = new Map([
  ["tomato", 42], ["banana", 36], ["spinach", 32], ["avocado", 78],
  ["milk", 62], ["eggs", 74], ["yogurt", 58], ["bread", 89],
  ["pasta", 49], ["honey", 145], ["chips", 35], ["chocolate", 99],
  ["juice", 110], ["coffee", 185], ["strawberry", 115], ["sparkling", 65]
]);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port number.");
}

fs.mkdirSync(dataDirectory, { recursive: true });

const database = new DatabaseSync(databasePath);
database.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT ''
  );
  INSERT OR IGNORE INTO profile (id) VALUES (1);

  CREATE TABLE IF NOT EXISTS addresses (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    address TEXT NOT NULL,
    is_default INTEGER NOT NULL CHECK (is_default IN (0, 1))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_default_address
    ON addresses (is_default) WHERE is_default = 1;

  CREATE TABLE IF NOT EXISTS favorites (
    product_id TEXT PRIMARY KEY
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    address TEXT NOT NULL,
    total INTEGER NOT NULL CHECK (total >= 0)
  );

  CREATE TABLE IF NOT EXISTS order_items (
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
    PRIMARY KEY (order_id, product_id)
  );
`);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function responseHeaders(contentType) {
  return {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'"
  };
}

function sendJson(response, status, value) {
  response.writeHead(status, responseHeaders("application/json; charset=utf-8"));
  response.end(JSON.stringify(value));
}

function sendText(response, status, value, contentType) {
  response.writeHead(status, responseHeaders(contentType));
  response.end(value);
}

function assertObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, `${label} must be an object.`);
  }
}

function assertString(value, label, maximum, allowEmpty) {
  if (typeof value !== "string" || value.length > maximum || (!allowEmpty && !value.trim())) {
    throw new HttpError(400, `${label} is invalid.`);
  }
}

async function readJson(request) {
  const contentType = request.headers["content-type"] || "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    throw new HttpError(415, "Content-Type must be application/json.");
  }

  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > bodyLimit) throw new HttpError(413, "Request body is too large.");
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Request body must contain valid JSON.");
  }
}

function withTransaction(operation) {
  database.exec("BEGIN IMMEDIATE");
  try {
    const result = operation();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function readAccount() {
  const profile = database.prepare(
    "SELECT name, email, phone FROM profile WHERE id = 1"
  ).get();
  const addresses = database.prepare(
    "SELECT id, label, address, is_default FROM addresses ORDER BY is_default DESC, rowid"
  ).all().map((address) => ({
    id: address.id,
    label: address.label,
    address: address.address,
    isDefault: Boolean(address.is_default)
  }));
  const favorites = database.prepare(
    "SELECT product_id FROM favorites ORDER BY rowid"
  ).all().map((item) => item.product_id);
  return { profile, addresses, favorites };
}

function validateAccount(value) {
  assertObject(value, "Account");
  assertObject(value.profile, "Profile");
  assertString(value.profile.name, "Name", 80, true);
  assertString(value.profile.email, "Email", 254, true);
  assertString(value.profile.phone, "Phone", 18, true);
  if (value.profile.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.profile.email)) {
    throw new HttpError(400, "Email is invalid.");
  }
  if (value.profile.phone && !/^[0-9]{8,18}$/.test(value.profile.phone)) {
    throw new HttpError(400, "Phone must contain 8 to 18 digits.");
  }
  if (!Array.isArray(value.addresses) || value.addresses.length > 30) {
    throw new HttpError(400, "Addresses are invalid.");
  }
  if (!Array.isArray(value.favorites) || value.favorites.length > products.size) {
    throw new HttpError(400, "Favorites are invalid.");
  }

  const addressIds = new Set();
  let defaultCount = 0;
  for (const address of value.addresses) {
    assertObject(address, "Address");
    assertString(address.id, "Address ID", 80, false);
    assertString(address.label, "Address label", 60, false);
    assertString(address.address, "Address", 500, false);
    if (typeof address.isDefault !== "boolean" || addressIds.has(address.id)) {
      throw new HttpError(400, "Address default or ID is invalid.");
    }
    addressIds.add(address.id);
    if (address.isDefault) defaultCount += 1;
  }
  if (defaultCount > 1) throw new HttpError(400, "Only one address can be the default.");

  const favoriteIds = new Set();
  for (const id of value.favorites) {
    if (typeof id !== "string" || !products.has(id) || favoriteIds.has(id)) {
      throw new HttpError(400, "Favorite product is invalid.");
    }
    favoriteIds.add(id);
  }
}

function saveAccount(value) {
  validateAccount(value);
  withTransaction(() => {
    database.prepare(
      "UPDATE profile SET name = ?, email = ?, phone = ? WHERE id = 1"
    ).run(value.profile.name.trim(), value.profile.email.trim(), value.profile.phone.trim());
    database.exec("DELETE FROM addresses; DELETE FROM favorites;");

    const insertAddress = database.prepare(
      "INSERT INTO addresses (id, label, address, is_default) VALUES (?, ?, ?, ?)"
    );
    for (const address of value.addresses) {
      insertAddress.run(address.id, address.label.trim(), address.address.trim(), address.isDefault ? 1 : 0);
    }

    const insertFavorite = database.prepare("INSERT INTO favorites (product_id) VALUES (?)");
    for (const id of value.favorites) insertFavorite.run(id);
  });
  return readAccount();
}

function readOrder(id) {
  const order = database.prepare(
    "SELECT id, created_at, address, total FROM orders WHERE id = ?"
  ).get(id);
  if (!order) return null;
  const items = database.prepare(
    "SELECT product_id, quantity, unit_price FROM order_items WHERE order_id = ? ORDER BY rowid"
  ).all(id).map((item) => ({
    id: item.product_id,
    quantity: item.quantity,
    price: item.unit_price
  }));
  return {
    id: order.id,
    createdAt: order.created_at,
    address: order.address,
    total: order.total,
    items
  };
}

function createOrder(value) {
  assertObject(value, "Order");
  assertString(value.address, "Delivery address", 500, false);
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > products.size) {
    throw new HttpError(400, "Order items are invalid.");
  }

  const itemIds = new Set();
  const items = value.items.map((item) => {
    assertObject(item, "Order item");
    if (typeof item.id !== "string" || !products.has(item.id) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 || itemIds.has(item.id)) {
      throw new HttpError(400, "Order item is invalid.");
    }
    itemIds.add(item.id);
    return { id: item.id, quantity: item.quantity, price: products.get(item.id) };
  });
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const order = {
    id: `PPT-${randomUUID().slice(0, 8).toUpperCase()}`,
    createdAt: new Date().toISOString(),
    address: value.address.trim(),
    items,
    total
  };

  withTransaction(() => {
    database.prepare(
      "INSERT INTO orders (id, created_at, address, total) VALUES (?, ?, ?, ?)"
    ).run(order.id, order.createdAt, order.address, order.total);
    const insertItem = database.prepare(
      "INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)"
    );
    for (const item of items) {
      insertItem.run(order.id, item.id, item.quantity, item.price);
    }
  });
  return order;
}

async function handleApi(request, response, url) {
  const { pathname } = url;
  if (pathname === "/api/health" && request.method === "GET") {
    sendJson(response, 200, { status: "ok", database: "sqlite" });
    return;
  }
  if (pathname === "/api/account" && request.method === "GET") {
    sendJson(response, 200, readAccount());
    return;
  }
  if (pathname === "/api/account" && request.method === "PUT") {
    sendJson(response, 200, saveAccount(await readJson(request)));
    return;
  }
  if (pathname === "/api/account" && request.method === "DELETE") {
    withTransaction(() => {
      database.prepare("UPDATE profile SET name = '', email = '', phone = '' WHERE id = 1").run();
      database.exec("DELETE FROM addresses; DELETE FROM favorites; DELETE FROM orders;");
    });
    sendJson(response, 200, { ok: true });
    return;
  }
  if (pathname === "/api/orders" && request.method === "GET") {
    const ids = database.prepare("SELECT id FROM orders ORDER BY created_at DESC").all();
    sendJson(response, 200, ids.map((item) => readOrder(item.id)));
    return;
  }
  if (pathname === "/api/orders" && request.method === "POST") {
    sendJson(response, 201, createOrder(await readJson(request)));
    return;
  }
  const orderMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
  if (orderMatch && request.method === "GET") {
    let id;
    try {
      id = decodeURIComponent(orderMatch[1]);
    } catch {
      throw new HttpError(400, "Order ID is invalid.");
    }
    const order = readOrder(id);
    if (!order) throw new HttpError(404, "Order was not found.");
    sendJson(response, 200, order);
    return;
  }
  throw new HttpError(404, "API route was not found.");
}

const staticFiles = new Map([
  ["/", ["public/index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["public/index.html", "text/html; charset=utf-8"]],
  ["/css/styles.css", ["public/css/styles.css", "text/css; charset=utf-8"]],
  ["/js/config.js", ["public/js/config.js", "text/javascript; charset=utf-8"]],
  ["/js/app.js", ["public/js/app.js", "text/javascript; charset=utf-8"]]
]);

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${host}:${port}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }
    const file = staticFiles.get(url.pathname);
    if (!file || (request.method !== "GET" && request.method !== "HEAD")) {
      sendJson(response, 404, { error: "Resource was not found." });
      return;
    }
    const content = await fs.promises.readFile(path.join(__dirname, file[0]));
    response.writeHead(200, responseHeaders(file[1]));
    response.end(request.method === "HEAD" ? undefined : content);
  } catch (error) {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    if (error instanceof HttpError) {
      sendJson(response, error.status, { error: error.message });
      return;
    }
    console.error("Pepto server request failed.", error);
    sendJson(response, 500, { error: "An unexpected server error occurred." });
  }
});

server.listen(port, host, () => {
  console.log(`Pepto is running at http://${host}:${port}`);
  console.log(`SQLite database: ${databasePath}`);
});

function shutdown() {
  server.close(() => {
    database.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
