# TradeSimulator

A full-stack paper trading platform for practicing stock and crypto trading with
virtual money. Crypto prices are pulled live from CoinGecko; stock prices are
realistically simulated (no paid market-data subscription required). Comes
with a real order book (market + limit orders), a portfolio ledger, and
performance analytics — all backed by a real database, no fake local state.

## What's inside

```
tradesim/
├── backend/     Node.js + Express API, SQLite database
└── frontend/    React + Vite single-page app
```

**Backend**
- Auth: signup/login with hashed passwords (bcrypt) and JWT sessions
- Market data: live crypto quotes (CoinGecko), simulated stock quotes (random-walk model)
- Orders: market orders fill instantly; limit orders sit pending and are matched by a background job every 3 seconds
- Portfolio: cash balance, holdings with average cost basis, realized/unrealized P&L
- Net worth history snapshots for the portfolio chart
- Storage: SQLite via Node's built-in `node:sqlite` module — no native build step, no external database server to install

**Frontend**
- Dashboard: net worth, cash, holdings value, all-time P&L, open positions table, net-worth chart
- Markets: searchable/filterable live price table for every tradable stock and crypto asset
- Trade: order ticket with market/limit orders, live price chart, position summary
- History: full order history with pending/filled/cancelled status and cancel action
- A scrolling ticker tape across the top shows every asset's live price, like a real trading floor

## Requirements

- **Node.js 22.5 or newer** (the backend uses the built-in `node:sqlite` module, which needs this version or later)

Check your version with `node -v`. If you're on an older Node, either upgrade
(recommended — [nodejs.org](https://nodejs.org)) or see "Using an older Node
version" below.

## Setup

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env    # edit JWT_SECRET if you like
npm start
```

The API runs at `http://localhost:4000`. On first run it creates
`backend/data/tradesim.db` automatically — nothing else to configure.

### 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The dev server proxies `/api` requests to the
backend on port 4000, so both need to be running.

### 3. Sign up and trade

Create an account (you can use any email format, nothing is actually sent) —
every new account starts with **$100,000** in virtual cash. Browse Markets,
place an order on the Trade page, and watch your portfolio update live.

### Demo account (no signup required)

The backend automatically seeds a public **demo** account the first time it
starts (see `backend/seed.js`), pre-loaded with realistic backdated trades,
open positions, and net-worth history — so anyone opening the app sees a
populated Dashboard immediately instead of an empty account.

- Click **"Try the Demo →"** on the login page, or log in manually with:
  - username: `demo`
  - password: `demo12345`

Seeding is idempotent — it only runs once (checked against the DB), so
restarting the server won't reset or duplicate the demo account's data. If you
redeploy to a host with an ephemeral filesystem (see "Deploying" below), the
demo account will simply be reseeded fresh on the next cold start.

## How the simulated data works

- **Crypto (BTC, ETH, SOL, DOGE, ADA, XRP):** fetched live from CoinGecko's
  free public API every 15 seconds. If the request fails (rate limit, no
  network), the backend automatically falls back to a simulated random walk
  from the last known price so the app keeps working — you'll see a `sim`
  tag next to the asset when this happens.
- **Stocks (AAPL, MSFT, GOOGL, AMZN, TSLA, NVDA, META, NFLX, JPM, DIS):**
  simulated with a mean-reverting random walk, ticking every 2 seconds. This
  is deliberate — free real-time stock APIs are either delayed, rate-limited,
  or paid, and the brief calls out wanting *realistic*, *unthrottled* data to
  practice against.

To swap in a real stock data provider later (e.g. Alpaca, Polygon.io,
Finnhub), replace the contents of `getStockQuote`/`tickStocks` in
`backend/services/priceEngine.js` with calls to that API — the rest of the
app (orders, portfolio, charts) doesn't need to change.

## Order types

- **Market order:** fills immediately at the current quoted price.
- **Limit order:** you set a target price. A background job checks pending
  limit orders every 3 seconds and fills them the moment the market price
  crosses your limit (≤ your price for buys, ≥ your price for sells). You can
  cancel a pending limit order any time from the History page.

## Using an older Node version

If upgrading Node isn't an option, swap the database layer back to
[`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3):

1. `npm install better-sqlite3` in `backend/`
2. In `backend/db.js`, replace `const { DatabaseSync } = require('node:sqlite');`
   with `const Database = require('better-sqlite3');` and
   `new DatabaseSync(...)` with `new Database(...)`
3. Remove the custom `db.transaction` shim at the bottom of `db.js` —
   better-sqlite3 ships its own `db.transaction(fn)` helper with the same API.

Everything else (routes, trade engine, frontend) stays the same.

## Extending this project

Ideas if you want to keep building:
- Order types: stop-loss, stop-limit
- Leaderboards comparing net worth across users (great capstone feature for a
  finance class)
- Backtesting mode: replay historical price data instead of live/simulated
  ticks
- Watchlists and price alerts
- Multi-currency or fractional-share support
