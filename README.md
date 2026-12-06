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
- `public/js/config.js` — local-server storage mode
- `scripts/build-pages.js` — static GitHub Pages build
- `.github/workflows/pages.yml` — build and deploy workflow
- `server.js` — local HTTP API and static-file server
- `data/` — local SQLite database (ignored by Git)

## Deploy on GitHub Pages

The workflow builds the files in `public/` and deploys them whenever `main` is
updated. In the repository's **Settings → Pages**, choose **GitHub Actions** as
the deployment source for the clean root URL. If Pages is still configured to
publish from the branch root, `index.html` redirects visitors to the storefront
under `public/`. The build is also available locally with:

```powershell
npm run build:pages
```

GitHub Pages is static, so the deployed storefront stores profile details,
addresses, favorites, and demo orders in that browser's local storage. This
data is not shared with the local SQLite database or other devices. The local
`npm start` server continues to use SQLite.

## Local API

- `GET /api/health`
- `GET` and `PUT /api/account`
- `DELETE /api/account` clears the local profile, addresses, favorites, and orders
- `GET /api/orders`
- `GET /api/orders/:id`
- `POST /api/orders` creates a demo checkout using server-side product prices

This is a demo prototype. It has no authentication, payment processing, delivery
integration, or remote synchronization. Do not expose the local server to a
network or use it for production customer data.
