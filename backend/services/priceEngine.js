// priceEngine.js
// Stocks: simulated with a random-walk model, ticking every 2 seconds.
// Crypto: real live prices pulled from CoinGecko's public API, refreshed every 15 seconds.

const fetch = require('node-fetch');

// --- Mocked stock universe -------------------------------------------------
const STOCKS = [
  { symbol: 'AAPL', name: 'Apple Inc.', base: 210.5, vol: 0.006 },
  { symbol: 'MSFT', name: 'Microsoft Corp.', base: 445.2, vol: 0.005 },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', base: 178.3, vol: 0.007 },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', base: 205.7, vol: 0.008 },
  { symbol: 'TSLA', name: 'Tesla Inc.', base: 248.9, vol: 0.02 },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', base: 138.4, vol: 0.018 },
  { symbol: 'META', name: 'Meta Platforms Inc.', base: 512.6, vol: 0.012 },
  { symbol: 'NFLX', name: 'Netflix Inc.', base: 685.3, vol: 0.014 },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co.', base: 218.1, vol: 0.004 },
  { symbol: 'DIS', name: 'Walt Disney Co.', base: 112.4, vol: 0.009 },
];

const stockState = new Map();
STOCKS.forEach((s) => {
  stockState.set(s.symbol, {
    ...s,
    price: s.base,
    prevClose: s.base,
    history: [{ t: Date.now(), p: s.base }],
  });
});

function tickStocks() {
  const now = Date.now();
  for (const s of stockState.values()) {
    // Random walk with slight mean reversion toward base price
    const drift = (s.base - s.price) * 0.001;
    const shock = (Math.random() - 0.5) * 2 * s.vol * s.price;
    let next = s.price + drift + shock;
    if (next < 0.5) next = 0.5;
    s.price = Math.round(next * 100) / 100;
    s.history.push({ t: now, p: s.price });
    if (s.history.length > 500) s.history.shift();
  }
}

setInterval(tickStocks, 2000);

function getStockQuote(symbol) {
  const s = stockState.get(symbol.toUpperCase());
  if (!s) return null;
  return {
    symbol: s.symbol,
    name: s.name,
    assetType: 'stock',
    price: s.price,
    changePct: ((s.price - s.prevClose) / s.prevClose) * 100,
  };
}

function getAllStockQuotes() {
  return [...stockState.keys()].map(getStockQuote);
}

function getStockHistory(symbol) {
  const s = stockState.get(symbol.toUpperCase());
  return s ? s.history : [];
}

// Reset "prevClose" once a minute so change% reflects a rolling window
setInterval(() => {
  for (const s of stockState.values()) s.prevClose = s.price;
}, 60000);

// --- Live crypto universe (CoinGecko) --------------------------------------
const CRYPTO_IDS = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  DOGE: 'dogecoin',
  ADA: 'cardano',
  XRP: 'ripple',
};

let cryptoCache = {};
let cryptoHistory = {};
Object.keys(CRYPTO_IDS).forEach((sym) => (cryptoHistory[sym] = []));

async function refreshCrypto() {
  try {
    const ids = Object.values(CRYPTO_IDS).join(',');
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`;
    const res = await fetch(url, { timeout: 8000 });
    if (!res.ok) throw new Error(`CoinGecko responded ${res.status}`);
    const data = await res.json();
    const now = Date.now();
    for (const [sym, id] of Object.entries(CRYPTO_IDS)) {
      const entry = data[id];
      if (!entry) continue;
      cryptoCache[sym] = {
        symbol: sym,
        name: id.charAt(0).toUpperCase() + id.slice(1),
        assetType: 'crypto',
        price: entry.usd,
        changePct: entry.usd_24h_change || 0,
        live: true,
      };
      const hist = cryptoHistory[sym];
      hist.push({ t: now, p: entry.usd });
      if (hist.length > 500) hist.shift();
    }
  } catch (err) {
    // Live fetch failed (e.g. no network access) - fall back to a simulated
    // price so the app keeps working offline. Existing cached prices, if any,
    // are nudged with a small random walk instead of going stale.
    const now = Date.now();
    for (const sym of Object.keys(CRYPTO_IDS)) {
      const prev = cryptoCache[sym];
      const basePrice = prev ? prev.price : { BTC: 62000, ETH: 3400, SOL: 145, DOGE: 0.15, ADA: 0.45, XRP: 0.55 }[sym];
      const shock = (Math.random() - 0.5) * 0.01 * basePrice;
      const price = Math.max(0.0001, basePrice + shock);
      cryptoCache[sym] = {
        symbol: sym,
        name: sym,
        assetType: 'crypto',
        price: Math.round(price * 10000) / 10000,
        changePct: prev ? prev.changePct : 0,
        live: false,
      };
      const hist = cryptoHistory[sym];
      hist.push({ t: now, p: price });
      if (hist.length > 500) hist.shift();
    }
    console.warn('[priceEngine] Live crypto fetch failed, using simulated fallback:', err.message);
  }
}

refreshCrypto();
setInterval(refreshCrypto, 15000);

function getCryptoQuote(symbol) {
  return cryptoCache[symbol.toUpperCase()] || null;
}

function getAllCryptoQuotes() {
  return Object.values(cryptoCache);
}

function getCryptoHistory(symbol) {
  return cryptoHistory[symbol.toUpperCase()] || [];
}

// --- Unified lookups --------------------------------------------------------
function getQuote(symbol, assetType) {
  if (assetType === 'crypto') return getCryptoQuote(symbol);
  return getStockQuote(symbol);
}

function getAllQuotes() {
  return [...getAllStockQuotes(), ...getAllCryptoQuotes()];
}

function getHistory(symbol, assetType) {
  if (assetType === 'crypto') return getCryptoHistory(symbol);
  return getStockHistory(symbol);
}

module.exports = {
  getQuote,
  getAllQuotes,
  getHistory,
  getAllStockQuotes,
  getAllCryptoQuotes,
};
