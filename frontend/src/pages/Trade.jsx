import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../api';
import LineChartPanel from '../components/LineChartPanel';
import './shared.css';
import './Trade.css';

function fmtUsd(n) {
  return `$${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function Trade() {
  const location = useLocation();
  const [quotes, setQuotes] = useState([]);
  const [symbol, setSymbol] = useState(location.state?.symbol || 'AAPL');
  const [assetType, setAssetType] = useState(location.state?.assetType || 'stock');
  const [side, setSide] = useState('buy');
  const [orderType, setOrderType] = useState('market');
  const [quantity, setQuantity] = useState('1');
  const [limitPrice, setLimitPrice] = useState('');
  const [history, setHistory] = useState([]);
  const [portfolio, setPortfolio] = useState(null);
  const [message, setMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const data = await api.getQuotes();
        if (alive) setQuotes(data.quotes);
      } catch {
        /* keep last known quotes on transient errors */
      }
    }
    load();
    const id = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    async function loadHistory() {
      try {
        const data = await api.getHistory(assetType, symbol);
        if (alive) setHistory(data.history);
      } catch {
        /* chart just stays empty */
      }
    }
    loadHistory();
    const id = setInterval(loadHistory, 4000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [symbol, assetType]);

  useEffect(() => {
    let alive = true;
    api
      .getPortfolio()
      .then((p) => alive && setPortfolio(p))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [message]);

  const quote = useMemo(() => quotes.find((q) => q.symbol === symbol), [quotes, symbol]);
  const holding = useMemo(() => portfolio?.positions.find((p) => p.symbol === symbol), [portfolio, symbol]);

  const qty = Number(quantity) || 0;
  const referencePrice = orderType === 'market' ? quote?.price : Number(limitPrice) || quote?.price || 0;
  const estimatedTotal = qty * (referencePrice || 0);

  function selectSymbol(sym) {
    const q = quotes.find((x) => x.symbol === sym);
    setSymbol(sym);
    if (q) setAssetType(q.assetType);
    setMessage(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      const payload = {
        symbol,
        assetType,
        side,
        orderType,
        quantity: qty,
      };
      if (orderType === 'limit') payload.limitPrice = Number(limitPrice);
      const { order } = await api.placeOrder(payload);
      setMessage({
        type: 'success',
        text:
          order.status === 'filled'
            ? `Filled: ${side} ${qty} ${symbol} at ${fmtUsd(order.fill_price)}.`
            : `Limit order placed. It will fill once ${symbol} reaches ${fmtUsd(order.limit_price)}.`,
      });
      setQuantity('1');
      setLimitPrice('');
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Trade</h1>
          <p className="page-subtitle">Place a market or limit order with your virtual balance.</p>
        </div>
      </div>

      <div className="trade-layout">
        <div className="card panel trade-chart-panel">
          <div className="panel-header">
            <div className="trade-symbol-select">
              <select value={symbol} onChange={(e) => selectSymbol(e.target.value)}>
                {quotes.map((q) => (
                  <option key={q.symbol} value={q.symbol}>
                    {q.symbol} — {q.name}
                  </option>
                ))}
              </select>
              <span className={`badge ${assetType === 'crypto' ? 'badge-crypto' : 'badge-stock'}`}>
                {assetType}
              </span>
            </div>
            {quote && (
              <div className="trade-current-price">
                <span className="mono">{fmtUsd(quote.price)}</span>
                <span className={`mono ${quote.changePct >= 0 ? 'up' : 'down'}`}>
                  {quote.changePct >= 0 ? '▲' : '▼'} {Math.abs(quote.changePct).toFixed(2)}%
                </span>
              </div>
            )}
          </div>
          <LineChartPanel
            data={history}
            color={assetType === 'crypto' ? '#e8b34c' : '#35a7ff'}
            height={280}
          />
          {holding && (
            <div className="trade-holding-note">
              You currently hold <strong className="mono">{holding.quantity}</strong> {symbol} at an average cost of{' '}
              <strong className="mono">{fmtUsd(holding.avg_price)}</strong>.
            </div>
          )}
        </div>

        <form className="card panel trade-form" onSubmit={handleSubmit}>
          <div className="side-toggle">
            <button
              type="button"
              className={`side-btn ${side === 'buy' ? 'active-buy' : ''}`}
              onClick={() => setSide('buy')}
            >
              Buy
            </button>
            <button
              type="button"
              className={`side-btn ${side === 'sell' ? 'active-sell' : ''}`}
              onClick={() => setSide('sell')}
            >
              Sell
            </button>
          </div>

          <div>
            <label htmlFor="orderType">Order type</label>
            <select id="orderType" value={orderType} onChange={(e) => setOrderType(e.target.value)}>
              <option value="market">Market — fill immediately</option>
              <option value="limit">Limit — fill at your price</option>
            </select>
          </div>

          <div>
            <label htmlFor="quantity">Quantity</label>
            <input
              id="quantity"
              type="number"
              min="0"
              step="any"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </div>

          {orderType === 'limit' && (
            <div>
              <label htmlFor="limitPrice">Limit price (USD)</label>
              <input
                id="limitPrice"
                type="number"
                min="0"
                step="any"
                value={limitPrice}
                onChange={(e) => setLimitPrice(e.target.value)}
                placeholder={quote ? quote.price.toFixed(2) : ''}
                required
              />
            </div>
          )}

          <div className="trade-summary">
            <div className="trade-summary-row">
              <span>Est. {orderType === 'market' ? 'price' : 'reference price'}</span>
              <span className="mono">{referencePrice ? fmtUsd(referencePrice) : '—'}</span>
            </div>
            <div className="trade-summary-row">
              <span>Est. total</span>
              <span className="mono">{fmtUsd(estimatedTotal)}</span>
            </div>
            <div className="trade-summary-row muted">
              <span>Cash available</span>
              <span className="mono">{fmtUsd(portfolio?.cashBalance ?? 0)}</span>
            </div>
          </div>

          {message && (
            <div className={message.type === 'error' ? 'banner-error' : 'banner-info'}>{message.text}</div>
          )}

          <button
            type="submit"
            className={`btn ${side === 'buy' ? 'btn-gain' : 'btn-loss'} trade-submit`}
            disabled={submitting || !symbol || qty <= 0}
          >
            {submitting ? 'Placing order…' : `${side === 'buy' ? 'Buy' : 'Sell'} ${symbol}`}
          </button>
        </form>
      </div>
    </div>
  );
}
