import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import StatCard from '../components/StatCard';
import LineChartPanel from '../components/LineChartPanel';
import { useAuth } from '../context/AuthContext';
import './shared.css';

import PortfolioAnalytics from '../components/PortfolioAnalytics';
const STARTING_CASH = 100000;

function fmtUsd(n) {
  return `$${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [portfolio, setPortfolio] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const [p, h] = await Promise.all([api.getPortfolio(), api.getPortfolioHistory()]);
        if (!alive) return;
        setPortfolio(p);
        setHistory(h.history.map((row) => ({ t: new Date(row.recorded_at + 'Z').getTime(), p: row.net_worth })));
      } catch (err) {
        if (alive) setError(err.message);
      }
    }
    load();
    const id = setInterval(load, 8000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const netWorth = portfolio?.netWorth ?? STARTING_CASH;
  const totalPnl = netWorth - STARTING_CASH;
  const totalPnlPct = (totalPnl / STARTING_CASH) * 100;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome back, {user?.username}</h1>
          <p className="page-subtitle">Here's how your paper portfolio is doing today.</p>
        </div>
        <Link to="/trade" className="btn btn-gold">
          Place a trade
        </Link>
      </div>

      {error && <div className="banner-error">{error}</div>}

      <div className="stat-grid">
        <StatCard label="Net worth" value={fmtUsd(netWorth)} />
        <StatCard label="Cash available" value={fmtUsd(portfolio?.cashBalance ?? STARTING_CASH)} />
        <StatCard label="Holdings value" value={fmtUsd(portfolio?.holdingsValue ?? 0)} />
        <StatCard
          label="All-time P&L"
          value={`${totalPnl >= 0 ? '+' : ''}${fmtUsd(totalPnl)}`}
          sublabel={`${totalPnlPct >= 0 ? '+' : ''}${totalPnlPct.toFixed(2)}% vs. starting $100,000`}
          tone={totalPnl >= 0 ? 'up' : 'down'}
        />
      </div>

      <div className="card panel">
        <div className="panel-header">
          <h2>Net worth over time</h2>
        </div>
        <LineChartPanel data={history} color="#e8b34c" />
      </div>

      <div className="card panel">
        <div className="panel-header">
          <h2>Open positions</h2>
          <Link to="/markets" className="panel-link">
            Browse markets →
          </Link>
        </div>

        {(!portfolio || portfolio.positions.length === 0) && (
          <div className="empty-state">
            No open positions yet. <Link to="/trade">Place your first trade</Link> to get started.
          </div>
        )}

        {portfolio && portfolio.positions.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Type</th>
                <th>Qty</th>
                <th>Avg. cost</th>
                <th>Current price</th>
                <th>Market value</th>
                <th>Unrealized P&L</th>
              </tr>
            </thead>
            <tbody>
              {portfolio.positions.map((pos) => (
                <tr key={pos.id}>
                  <td className="mono symbol-cell">{pos.symbol}</td>
                  <td>
                    <span className={`badge ${pos.asset_type === 'crypto' ? 'badge-crypto' : 'badge-stock'}`}>
                      {pos.asset_type}
                    </span>
                  </td>
                  <td className="mono">{pos.quantity}</td>
                  <td className="mono">{fmtUsd(pos.avg_price)}</td>
                  <td className="mono">{fmtUsd(pos.currentPrice)}</td>
                  <td className="mono">{fmtUsd(pos.marketValue)}</td>
                  <td className={`mono ${pos.unrealizedPnl >= 0 ? 'up' : 'down'}`}>
                    {pos.unrealizedPnl >= 0 ? '+' : ''}
                    {fmtUsd(pos.unrealizedPnl)} ({pos.unrealizedPnlPct >= 0 ? '+' : ''}
                    {pos.unrealizedPnlPct.toFixed(2)}%)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <PortfolioAnalytics />
    </div>
  );
}
