const express = require('express');
const priceEngine = require('../services/priceEngine');

const router = express.Router();

// GET /api/market/quotes - all tradable assets
router.get('/quotes', (req, res) => {
  res.json({ quotes: priceEngine.getAllQuotes() });
});

// GET /api/market/quote/:assetType/:symbol - single quote
router.get('/quote/:assetType/:symbol', (req, res) => {
  const { assetType, symbol } = req.params;
  const quote = priceEngine.getQuote(symbol, assetType);
  if (!quote) return res.status(404).json({ error: 'Unknown symbol' });
  res.json({ quote });
});

// GET /api/market/history/:assetType/:symbol - price history for charting
router.get('/history/:assetType/:symbol', (req, res) => {
  const { assetType, symbol } = req.params;
  const history = priceEngine.getHistory(symbol, assetType);
  res.json({ history });
});

module.exports = router;
