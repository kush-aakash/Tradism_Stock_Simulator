// seed.js
//
// Provisions a public "demo" account with realistic backdated trades, holdings,
// and net-worth history, so anyone who opens the deployed link can click
// "Try the Demo" and immediately see a populated Dashboard/Trade/History —
// no signup required.
//
// Safe to run multiple times: it's a no-op if the demo user already exists.
// Called automatically once at server startup (see server.js).

const bcrypt = require('bcryptjs');
const db = require('./db');

const DEMO_USERNAME = 'demo';
const DEMO_EMAIL = 'demo@tradesim.app';
const DEMO_PASSWORD = 'demo12345'; // shown on the login page, not a real secret

function daysAgo(n) {
  const d = new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

// A handful of closed and open positions, chosen to produce a realistic-looking
// mix of wins/losses/holdings once the analytics route (FIFO matching) runs over them.
const DEMO_TRADES = [
  // symbol, assetType, side, quantity, price, daysAgoOfFill
  ['AAPL', 'stock', 'buy', 15, 190.10, 14],
  ['AAPL', 'stock', 'sell', 5, 205.40, 6],   // closed lot: profit
  ['TSLA', 'stock', 'buy', 8, 260.00, 12],
  ['TSLA', 'stock', 'sell', 8, 245.50, 5],   // closed lot: loss
  ['MSFT', 'stock', 'buy', 3, 430.00, 7],
  ['MSFT', 'stock', 'sell', 3, 448.75, 2],   // closed lot: profit
  ['NVDA', 'stock', 'buy', 5, 120.00, 8],    // still held
  ['BTC', 'crypto', 'buy', 0.05, 58000, 9],  // still held
];

function seedDemoAccount() {
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(DEMO_USERNAME);
  if (existing) return; // already seeded

  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  const STARTING_CASH = 100000;

  const insertUser = db.prepare(
    'INSERT INTO users (username, email, password_hash, cash_balance, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  const info = insertUser.run(DEMO_USERNAME, DEMO_EMAIL, passwordHash, STARTING_CASH, daysAgo(15));
  const userId = info.lastInsertRowid;

  const insertOrder = db.prepare(`
    INSERT INTO orders (user_id, symbol, asset_type, side, order_type, quantity, status, fill_price, created_at, filled_at)
    VALUES (?, ?, ?, ?, 'market', ?, 'filled', ?, ?, ?)
  `);
  const insertTxn = db.prepare(`
    INSERT INTO transactions (user_id, order_id, symbol, asset_type, side, quantity, price, total, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const upsertHolding = db.prepare(
    'SELECT * FROM holdings WHERE user_id = ? AND symbol = ?'
  );
  const insertHolding = db.prepare(
    'INSERT INTO holdings (user_id, symbol, asset_type, quantity, avg_price) VALUES (?, ?, ?, ?, ?)'
  );
  const updateHolding = db.prepare(
    'UPDATE holdings SET quantity = ?, avg_price = ? WHERE id = ?'
  );

  let cash = STARTING_CASH;

  for (const [symbol, assetType, side, quantity, price, ago] of DEMO_TRADES) {
    const ts = daysAgo(ago);
    const total = quantity * price;

    const orderInfo = insertOrder.run(userId, symbol, assetType, side, quantity, price, ts, ts);
    insertTxn.run(userId, orderInfo.lastInsertRowid, symbol, assetType, side, quantity, price, total, ts);

    const holding = upsertHolding.get(userId, symbol);

    if (side === 'buy') {
      cash -= total;
      if (holding) {
        const newQty = holding.quantity + quantity;
        const newAvg = (holding.avg_price * holding.quantity + total) / newQty;
        updateHolding.run(newQty, newAvg, holding.id);
      } else {
        insertHolding.run(userId, symbol, assetType, quantity, price);
      }
    } else {
      cash += total;
      const newQty = holding.quantity - quantity;
      if (newQty <= 1e-9) {
        db.prepare('DELETE FROM holdings WHERE id = ?').run(holding.id);
      } else {
        updateHolding.run(newQty, holding.avg_price, holding.id);
      }
    }
  }

  db.prepare('UPDATE users SET cash_balance = ? WHERE id = ?').run(cash, userId);

  // Net worth history: a gently trending 14-day series ending near the current
  // cash + holdings value, so the Dashboard chart has something to draw.
  const insertSnapshot = db.prepare(
    'INSERT INTO net_worth_history (user_id, net_worth, recorded_at) VALUES (?, ?, ?)'
  );
  let netWorth = STARTING_CASH;
  for (let i = 14; i >= 0; i--) {
    netWorth += (Math.random() - 0.45) * 900; // slight upward drift with noise
    insertSnapshot.run(userId, Math.round(netWorth * 100) / 100, daysAgo(i));
  }

  console.log(`[seed] Demo account ready → username: "${DEMO_USERNAME}", password: "${DEMO_PASSWORD}"`);
}

module.exports = { seedDemoAccount, DEMO_USERNAME, DEMO_PASSWORD };
