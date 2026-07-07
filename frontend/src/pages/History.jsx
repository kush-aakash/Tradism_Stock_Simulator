import React, { useEffect, useState } from 'react';
import { api } from '../api';
import './shared.css';

function fmtUsd(n) {
  return `$${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function History() {
  const [orders, setOrders] = useState([]);
  const [tab, setTab] = useState('orders');
  const [error, setError] = useState('');
  const [cancellingId, setCancellingId] = useState(null);

  async function load() {
    try {
      const data = await api.getOrders();
      setOrders(data.orders);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, []);

  async function handleCancel(orderId) {
    setCancellingId(orderId);
    try {
      await api.cancelOrder(orderId);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingId(null);
    }
  }

  const filled = orders.filter((o) => o.status === 'filled');
  const pending = orders.filter((o) => o.status === 'pending');
  const rows = tab === 'pending' ? pending : tab === 'filled' ? filled : orders;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Order history</h1>
          <p className="page-subtitle">Every order you've placed, filled or pending.</p>
        </div>
      </div>

      {error && <div className="banner-error">{error}</div>}

      <div className="card panel">
        <div className="markets-filters" style={{ marginBottom: 18 }}>
          {[
            ['all', 'All orders'],
            ['pending', `Pending (${pending.length})`],
            ['filled', 'Filled'],
          ].map(([key, label]) => (
            <button
              key={key}
              className={`filter-chip ${tab === key ? 'active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Symbol</th>
              <th>Side</th>
              <th>Type</th>
              <th>Qty</th>
              <th>Price</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td className="mono">{new Date(o.created_at + 'Z').toLocaleString()}</td>
                <td className="mono symbol-cell">{o.symbol}</td>
                <td className={o.side === 'buy' ? 'up' : 'down'}>{o.side}</td>
                <td>{o.order_type}</td>
                <td className="mono">{o.quantity}</td>
                <td className="mono">
                  {o.status === 'filled' ? fmtUsd(o.fill_price) : o.limit_price ? `limit ${fmtUsd(o.limit_price)}` : '—'}
                </td>
                <td>
                  <span className={`status-pill status-${o.status}`}>{o.status}</span>
                </td>
                <td>
                  {o.status === 'pending' && (
                    <button
                      className="btn btn-ghost trade-btn"
                      onClick={() => handleCancel(o.id)}
                      disabled={cancellingId === o.id}
                    >
                      {cancellingId === o.id ? 'Cancelling…' : 'Cancel'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="empty-state">
                  No orders here yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
