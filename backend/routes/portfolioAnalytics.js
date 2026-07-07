// portfolioAnalytics.js
//
// Mounted in server.js as:
//   const portfolioAnalyticsRouter = require('./routes/portfolioAnalytics');
//   app.use('/api/analytics', requireAuth, portfolioAnalyticsRouter);
//
// Schema used here matches backend/db.js exactly:
//   transactions table:      id, user_id, symbol, asset_type, side ('buy'|'sell'),
//                             quantity, price, total, created_at
//                             (only filled trades are ever inserted here)
//   net_worth_history table: id, user_id, net_worth, recorded_at
//   holdings table:          user_id, symbol, asset_type, quantity, avg_price
//   getQuote(symbol, assetType) from services/priceEngine for live prices.
// ─────────────────────────────────────────────────────────────────────────────

const express = require('express');
const router = express.Router();
const db = require('../db');
const { getQuote } = require('../services/priceEngine');

function getCurrentPrice(symbol, assetType) {
  const quote = getQuote(symbol, assetType);
  return quote ? quote.price : 0;
}

// Static sector map for your simulated stock universe.
// Replace/extend with the actual tickers your app generates prices for.
const SECTOR_MAP = {
  AAPL: 'Technology', MSFT: 'Technology', GOOGL: 'Technology', NVDA: 'Technology',
  JPM: 'Financials', BAC: 'Financials', GS: 'Financials',
  XOM: 'Energy', CVX: 'Energy',
  JNJ: 'Healthcare', PFE: 'Healthcare', UNH: 'Healthcare',
  WMT: 'Consumer', KO: 'Consumer', PG: 'Consumer',
  BTC: 'Crypto', ETH: 'Crypto', SOL: 'Crypto', ADA: 'Crypto', DOGE: 'Crypto',
};

function getSector(symbol) {
  return SECTOR_MAP[symbol] || 'Other';
}

router.get('/portfolio', (req, res) => {
  try {
    const userId = req.userId; // set by requireAuth middleware

    // ── 1. Full trade history, oldest first ──────────────────────────────
    // Every row in `transactions` represents a filled trade, so there's no
    // status filter needed here (unlike `orders`, which also has pending/cancelled rows).
    const trades = db.prepare(`
      SELECT symbol, asset_type, side, quantity, price, created_at
      FROM transactions
      WHERE user_id = ?
      ORDER BY created_at ASC
    `).all(userId);

    // ── 2. FIFO lot matching per symbol → realized P&L, win rate, holding period ──
    // Every 'buy' pushes a lot onto that symbol's queue. Every 'sell' consumes
    // the oldest lots first (FIFO), which is the standard, defensible way to
    // compute realized gains when average-cost isn't tracked per-lot.
    const lotsBySymbol = {};
    let wins = 0, losses = 0, closedTrades = 0;
    let totalRealizedPnl = 0;
    let totalHoldingDaysWeighted = 0;

    for (const t of trades) {
      const qty = Number(t.quantity);
      const price = Number(t.price);
      const ts = new Date(t.created_at).getTime();
      if (!lotsBySymbol[t.symbol]) lotsBySymbol[t.symbol] = [];
      const lots = lotsBySymbol[t.symbol];

      if (t.side === 'buy') {
        lots.push({ qty, price, ts });
        continue;
      }

      // sell: consume oldest lots first
      let remaining = qty;
      let tradePnl = 0;
      let weightedHoldingDays = 0;

      while (remaining > 0 && lots.length > 0) {
        const lot = lots[0];
        const matchedQty = Math.min(lot.qty, remaining);
        tradePnl += (price - lot.price) * matchedQty;
        weightedHoldingDays += ((ts - lot.ts) / 86400000) * matchedQty;

        lot.qty -= matchedQty;
        remaining -= matchedQty;
        if (lot.qty <= 1e-9) lots.shift();
      }

      closedTrades += 1;
      totalRealizedPnl += tradePnl;
      totalHoldingDaysWeighted += weightedHoldingDays / qty;
      if (tradePnl >= 0) wins += 1; else losses += 1;
    }

    const winRate = closedTrades > 0 ? (wins / closedTrades) * 100 : 0;
    const avgHoldingPeriodDays = closedTrades > 0 ? totalHoldingDaysWeighted / closedTrades : 0;

    // ── 3. Net worth history → Sharpe ratio + annualized volatility ──────
    const history = db.prepare(`
      SELECT recorded_at, net_worth FROM net_worth_history
      WHERE user_id = ? ORDER BY recorded_at ASC
    `).all(userId);

    const dailyReturns = [];
    for (let i = 1; i < history.length; i++) {
      const prev = history[i - 1].net_worth;
      const curr = history[i].net_worth;
      if (prev > 0) dailyReturns.push((curr - prev) / prev);
    }

    const mean = dailyReturns.length
      ? dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length
      : 0;
    const variance = dailyReturns.length
      ? dailyReturns.reduce((a, b) => a + (b - mean) ** 2, 0) / dailyReturns.length
      : 0;
    const stdDev = Math.sqrt(variance);

    // Simplified Sharpe: risk-free rate treated as 0, purely for educational display.
    const sharpeRatio = stdDev > 0 ? (mean / stdDev) * Math.sqrt(252) : 0;
    const annualizedVolatilityPct = stdDev * Math.sqrt(252) * 100;

    // ── 4. Current holdings → sector allocation + best/worst performer ───
    const holdings = db.prepare(`
      SELECT symbol, asset_type, quantity, avg_price FROM holdings
      WHERE user_id = ? AND quantity > 0
    `).all(userId);

    const sectorTotals = {};
    let best = null, worst = null;

    const enrichedHoldings = holdings.map(h => {
      const currentPrice = getCurrentPrice(h.symbol, h.asset_type);
      const marketValue = currentPrice * h.quantity;
      const unrealizedPnlPct = h.avg_price > 0
        ? ((currentPrice - h.avg_price) / h.avg_price) * 100
        : 0;

      const sector = getSector(h.symbol);
      sectorTotals[sector] = (sectorTotals[sector] || 0) + marketValue;

      if (!best || unrealizedPnlPct > best.unrealizedPnlPct) {
        best = { symbol: h.symbol, unrealizedPnlPct };
      }
      if (!worst || unrealizedPnlPct < worst.unrealizedPnlPct) {
        worst = { symbol: h.symbol, unrealizedPnlPct };
      }

      return {
        symbol: h.symbol,
        assetType: h.asset_type,
        quantity: h.quantity,
        marketValue: Number(marketValue.toFixed(2)),
        unrealizedPnlPct: Number(unrealizedPnlPct.toFixed(2)),
      };
    });

    const totalValue = Object.values(sectorTotals).reduce((a, b) => a + b, 0);
    const sectorAllocation = Object.entries(sectorTotals).map(([sector, value]) => ({
      sector,
      value: Number(value.toFixed(2)),
      percent: totalValue > 0 ? Number(((value / totalValue) * 100).toFixed(1)) : 0,
    }));

    res.json({
      winRate: Number(winRate.toFixed(1)),
      closedTrades,
      wins,
      losses,
      totalRealizedPnl: Number(totalRealizedPnl.toFixed(2)),
      avgHoldingPeriodDays: Number(avgHoldingPeriodDays.toFixed(1)),
      sharpeRatio: Number(sharpeRatio.toFixed(2)),
      annualizedVolatilityPct: Number(annualizedVolatilityPct.toFixed(1)),
      bestAsset: best,
      worstAsset: worst,
      sectorAllocation,
      holdings: enrichedHoldings,
      netWorthHistory: history,
    });
  } catch (err) {
    console.error('Portfolio analytics error:', err);
    res.status(500).json({ error: 'Failed to compute portfolio analytics' });
  }
});

module.exports = router;
