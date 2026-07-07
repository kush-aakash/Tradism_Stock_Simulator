const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { placeOrder, cancelOrder, TradeError } = require('../services/tradeEngine');

const router = express.Router();
router.use(requireAuth);

// POST /api/orders - place a market or limit order
router.post('/', (req, res) => {
  const { symbol, assetType, side, orderType, quantity, limitPrice } = req.body || {};
  try {
    const order = placeOrder({
      userId: req.userId,
      symbol,
      assetType,
      side,
      orderType,
      quantity: Number(quantity),
      limitPrice: limitPrice ? Number(limitPrice) : null,
    });
    res.status(201).json({ order });
  } catch (err) {
    if (err instanceof TradeError) return res.status(400).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Failed to place order' });
  }
});

// GET /api/orders - full order history for the logged-in user
router.get('/', (req, res) => {
  const orders = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 200')
    .all(req.userId);
  res.json({ orders });
});

// GET /api/orders/transactions - filled transaction ledger
router.get('/transactions', (req, res) => {
  const transactions = db
    .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 200')
    .all(req.userId);
  res.json({ transactions });
});

// DELETE /api/orders/:id - cancel a pending limit order
router.delete('/:id', (req, res) => {
  try {
    const order = cancelOrder(req.userId, req.params.id);
    res.json({ order });
  } catch (err) {
    if (err instanceof TradeError) return res.status(400).json({ error: err.message });
    res.status(500).json({ error: 'Failed to cancel order' });
  }
});

module.exports = router;
