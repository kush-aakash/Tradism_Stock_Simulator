const db = require('../db');
const priceEngine = require('./priceEngine');

class TradeError extends Error {}

// Executes a fill for an order at a given price. Wrapped in a transaction so
// cash, holdings, the order row, and the transaction ledger stay consistent.
const executeFill = db.transaction((order, fillPrice) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(order.user_id);
  if (!user) throw new TradeError('User not found');

  const cost = fillPrice * order.quantity;

  if (order.side === 'buy') {
    if (user.cash_balance < cost) {
      throw new TradeError('Insufficient cash balance to fill this order');
    }
    db.prepare('UPDATE users SET cash_balance = cash_balance - ? WHERE id = ?').run(cost, user.id);

    const holding = db
      .prepare('SELECT * FROM holdings WHERE user_id = ? AND symbol = ?')
      .get(user.id, order.symbol);

    if (holding) {
      const newQty = holding.quantity + order.quantity;
      const newAvg = (holding.avg_price * holding.quantity + cost) / newQty;
      db.prepare('UPDATE holdings SET quantity = ?, avg_price = ? WHERE id = ?').run(newQty, newAvg, holding.id);
    } else {
      db.prepare(
        'INSERT INTO holdings (user_id, symbol, asset_type, quantity, avg_price) VALUES (?, ?, ?, ?, ?)'
      ).run(user.id, order.symbol, order.asset_type, order.quantity, fillPrice);
    }
  } else {
    // sell
    const holding = db
      .prepare('SELECT * FROM holdings WHERE user_id = ? AND symbol = ?')
      .get(user.id, order.symbol);
    if (!holding || holding.quantity < order.quantity) {
      throw new TradeError('Insufficient holdings to sell this quantity');
    }
    const newQty = holding.quantity - order.quantity;
    if (newQty <= 0.00000001) {
      db.prepare('DELETE FROM holdings WHERE id = ?').run(holding.id);
    } else {
      db.prepare('UPDATE holdings SET quantity = ? WHERE id = ?').run(newQty, holding.id);
    }
    db.prepare('UPDATE users SET cash_balance = cash_balance + ? WHERE id = ?').run(cost, user.id);
  }

  db.prepare(
    "UPDATE orders SET status = 'filled', fill_price = ?, filled_at = datetime('now') WHERE id = ?"
  ).run(fillPrice, order.id);

  db.prepare(
    'INSERT INTO transactions (user_id, order_id, symbol, asset_type, side, quantity, price, total) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(user.id, order.id, order.symbol, order.asset_type, order.side, order.quantity, fillPrice, cost);
});

// Places a new order. Market orders fill immediately at the current quote.
// Limit orders are stored as 'pending' and picked up by checkPendingLimitOrders.
function placeOrder({ userId, symbol, assetType, side, orderType, quantity, limitPrice }) {
  symbol = symbol.toUpperCase();
  if (!['buy', 'sell'].includes(side)) throw new TradeError('side must be buy or sell');
  if (!['market', 'limit'].includes(orderType)) throw new TradeError('orderType must be market or limit');
  if (!(quantity > 0)) throw new TradeError('quantity must be greater than zero');

  const quote = priceEngine.getQuote(symbol, assetType);
  if (!quote) throw new TradeError('Unknown or untradeable symbol');

  if (orderType === 'limit' && !(limitPrice > 0)) {
    throw new TradeError('limitPrice must be greater than zero for limit orders');
  }

  const info = db
    .prepare(
      'INSERT INTO orders (user_id, symbol, asset_type, side, order_type, quantity, limit_price, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(userId, symbol, assetType, side, orderType, quantity, limitPrice || null, 'pending');

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(info.lastInsertRowid);

  if (orderType === 'market') {
    executeFill(order, quote.price);
    return db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  }

  // Limit order: fill right away if the current price already satisfies it,
  // otherwise leave it pending for the background matcher.
  const satisfiedNow =
    (side === 'buy' && quote.price <= limitPrice) || (side === 'sell' && quote.price >= limitPrice);
  if (satisfiedNow) {
    executeFill(order, quote.price);
    return db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  }

  return order;
}

function cancelOrder(userId, orderId) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(orderId, userId);
  if (!order) throw new TradeError('Order not found');
  if (order.status !== 'pending') throw new TradeError('Only pending orders can be cancelled');
  db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(orderId);
  return { ...order, status: 'cancelled' };
}

// Background matcher: run periodically to fill pending limit orders whose
// condition is now satisfied by the latest quote.
function checkPendingLimitOrders() {
  const pending = db.prepare("SELECT * FROM orders WHERE status = 'pending' AND order_type = 'limit'").all();
  for (const order of pending) {
    const quote = priceEngine.getQuote(order.symbol, order.asset_type);
    if (!quote) continue;
    const satisfied =
      (order.side === 'buy' && quote.price <= order.limit_price) ||
      (order.side === 'sell' && quote.price >= order.limit_price);
    if (satisfied) {
      try {
        executeFill(order, quote.price);
      } catch (err) {
        // Not enough cash/holdings anymore - leave pending, user can cancel manually.
      }
    }
  }
}

setInterval(checkPendingLimitOrders, 3000);

function computeNetWorth(userId) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const holdings = db.prepare('SELECT * FROM holdings WHERE user_id = ?').all(userId);
  let holdingsValue = 0;
  const positions = holdings.map((h) => {
    const quote = priceEngine.getQuote(h.symbol, h.asset_type);
    const price = quote ? quote.price : h.avg_price;
    const marketValue = price * h.quantity;
    holdingsValue += marketValue;
    return {
      ...h,
      currentPrice: price,
      marketValue,
      unrealizedPnl: marketValue - h.avg_price * h.quantity,
      unrealizedPnlPct: h.avg_price > 0 ? ((price - h.avg_price) / h.avg_price) * 100 : 0,
    };
  });
  return {
    cashBalance: user.cash_balance,
    holdingsValue,
    netWorth: user.cash_balance + holdingsValue,
    positions,
  };
}

module.exports = { placeOrder, cancelOrder, computeNetWorth, TradeError };
