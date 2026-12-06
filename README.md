# Pepto local storefront

## Run locally

Requires Node.js 22.13 or newer. No npm packages are required.

```powershell
npm start
```

Open <http://127.0.0.1:3000>. The server binds to loopback only and creates
`data/pepto.sqlite` on first start. The database is ignored by Git.

## Project layout

- `public/index.html` — storefront shell
- `public/css/styles.css` — storefront styles
- `public/js/app.js` — browser application
- `server.js` — local HTTP API and static-file server
- `data/` — local SQLite database (ignored by Git)

## Local API

- `GET /api/health`
- `GET` and `PUT /api/account`
- `DELETE /api/account` clears the local profile, addresses, favorites, and orders
- `GET /api/orders`
- `GET /api/orders/:id`
- `POST /api/orders` creates a demo checkout using server-side product prices

This is a single-user local prototype. It has no authentication, payment
processing, delivery integration, or remote synchronization. Do not expose this
server to a network or use it for production customer data.
