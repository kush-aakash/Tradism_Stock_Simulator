import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import './shared.css';

function fmtPrice(q) {
  if (q.assetType === 'crypto' && q.price < 10) return q.price.toFixed(4);
  return q.price.toFixed(2);
}

export default function Markets() {
  const navigate = useNavigate();
  const [quotes, setQuotes] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const data = await api.getQuotes();
        if (alive) setQuotes(data.quotes);
      } catch (err) {
        if (alive) setError(err.message);
      }
    }
    load();
    const id = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const filtered = useMemo(() => {
    return quotes
      .filter((q) => filter === 'all' || q.assetType === filter)
      .filter((q) => `${q.symbol} ${q.name}`.toLowerCase().includes(search.toLowerCase()));
  }, [quotes, filter, search]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Markets</h1>
          <p className="page-subtitle">
            Crypto prices are live from the market. Stock prices are simulated for practice.
          </p>
        </div>
      </div>

      {error && <div className="banner-error">{error}</div>}

      <div className="card panel">
        <div className="markets-toolbar">
          <input
            placeholder="Search symbol or name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="markets-search"
          />
          <div className="markets-filters">
            {['all', 'stock', 'crypto'].map((f) => (
              <button
                key={f}
                className={`filter-chip ${filter === f ? 'active' : ''}`}
                onClick={() => setFilter(f)}
              >
                {f === 'all' ? 'All' : f === 'stock' ? 'Stocks' : 'Crypto'}
              </button>
            ))}
          </div>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Name</th>
              <th>Type</th>
              <th>Price</th>
              <th>24h change</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((q) => (
              <tr key={q.symbol}>
                <td className="mono symbol-cell">{q.symbol}</td>
                <td>{q.name}</td>
                <td>
                  <span className={`badge ${q.assetType === 'crypto' ? 'badge-crypto' : 'badge-stock'}`}>
                    {q.assetType}
                    {q.assetType === 'crypto' && q.live === false ? ' · sim' : ''}
                  </span>
                </td>
                <td className="mono">${fmtPrice(q)}</td>
                <td className={`mono ${q.changePct >= 0 ? 'up' : 'down'}`}>
                  {q.changePct >= 0 ? '▲' : '▼'} {Math.abs(q.changePct).toFixed(2)}%
                </td>
                <td>
                  <button
                    className="btn btn-ghost trade-btn"
                    onClick={() => navigate('/trade', { state: { symbol: q.symbol, assetType: q.assetType } })}
                  >
                    Trade
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="empty-state">
                  No assets match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
