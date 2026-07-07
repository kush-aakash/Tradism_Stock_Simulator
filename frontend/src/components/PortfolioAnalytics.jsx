// PortfolioAnalytics.jsx
//
// Drop into src/components/PortfolioAnalytics.jsx (or src/pages/) and render it
// on your Dashboard page, e.g.:
//
//   import PortfolioAnalytics from './components/PortfolioAnalytics';
//   <PortfolioAnalytics />
//
// Assumes: Vite dev proxy already routes /api → your backend (per your existing setup).
// The JWT is stored in localStorage as 'tradesim_token' (set by AuthContext.jsx on login/signup).

import { useEffect, useState } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';

const NAVY = '#0b1220';
const NAVY_LIGHT = '#121c33';
const GOLD = '#c9a227';
const GOLD_DIM = '#8a7220';
const TEXT = '#e8e6de';
const TEXT_DIM = '#8a92a6';
const RED = '#c9524f';

const SECTOR_COLORS = ['#c9a227', '#7d8fae', '#c9524f', '#4f9d8c', '#8a6cc9', '#c98a4f'];

function getAuthHeaders() {
  const token = localStorage.getItem('tradesim_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function StatCard({ label, value, sub, accent }) {
  return (
    <div style={{
      background: NAVY_LIGHT,
      border: `1px solid ${GOLD_DIM}44`,
      borderRadius: 4,
      padding: '16px 18px',
      minWidth: 150,
      flex: '1 1 150px',
    }}>
      <div style={{ fontSize: 11, letterSpacing: '0.08em', color: TEXT_DIM, textTransform: 'uppercase', fontFamily: 'monospace' }}>
        {label}
      </div>
      <div style={{ fontSize: 24, fontWeight: 600, color: accent || TEXT, fontFamily: 'monospace', marginTop: 4 }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: 12, color: TEXT_DIM, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

export default function PortfolioAnalytics() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/analytics/portfolio', { headers: getAuthHeaders() })
      .then(res => {
        if (!res.ok) throw new Error(`Request failed: ${res.status}`);
        return res.json();
      })
      .then(json => { if (!cancelled) setData(json); })
      .catch(err => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return <div style={{ color: TEXT_DIM, fontFamily: 'monospace', padding: 24 }}>Loading analytics…</div>;
  }
  if (error) {
    return <div style={{ color: RED, fontFamily: 'monospace', padding: 24 }}>Error: {error}</div>;
  }
  if (!data) return null;

  const pnlPositive = data.totalRealizedPnl >= 0;
  const chartData = data.netWorthHistory.map(h => ({
    date: new Date(h.recorded_at).toLocaleDateString(),
    netWorth: h.net_worth,
  }));

  return (
    <div style={{ background: NAVY, padding: 24, fontFamily: 'monospace', color: TEXT }}>
      <h2 style={{ color: GOLD, fontSize: 18, letterSpacing: '0.05em', marginBottom: 20, textTransform: 'uppercase' }}>
        Portfolio Analytics
      </h2>

      {/* Stat row */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        <StatCard label="Win Rate" value={`${data.winRate}%`} sub={`${data.wins}W / ${data.losses}L`} />
        <StatCard
          label="Realized P&L"
          value={`${pnlPositive ? '+' : ''}$${data.totalRealizedPnl.toLocaleString()}`}
          accent={pnlPositive ? '#4f9d8c' : RED}
        />
        <StatCard label="Sharpe Ratio" value={data.sharpeRatio} sub="annualized" />
        <StatCard label="Volatility" value={`${data.annualizedVolatilityPct}%`} sub="annualized" />
        <StatCard label="Avg Hold Period" value={`${data.avgHoldingPeriodDays}d`} />
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        <StatCard
          label="Best Performer"
          value={data.bestAsset ? data.bestAsset.symbol : '—'}
          sub={data.bestAsset ? `+${data.bestAsset.unrealizedPnlPct}%` : ''}
          accent="#4f9d8c"
        />
        <StatCard
          label="Worst Performer"
          value={data.worstAsset ? data.worstAsset.symbol : '—'}
          sub={data.worstAsset ? `${data.worstAsset.unrealizedPnlPct}%` : ''}
          accent={RED}
        />
      </div>

      {/* Net worth over time */}
      <div style={{ background: NAVY_LIGHT, border: `1px solid ${GOLD_DIM}44`, borderRadius: 4, padding: 16, marginBottom: 24 }}>
        <div style={{ fontSize: 11, color: TEXT_DIM, textTransform: 'uppercase', marginBottom: 8 }}>Net Worth History</div>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={chartData}>
            <defs>
              <linearGradient id="goldFade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={GOLD} stopOpacity={0.5} />
                <stop offset="100%" stopColor={GOLD} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#ffffff10" vertical={false} />
            <XAxis dataKey="date" stroke={TEXT_DIM} fontSize={11} />
            <YAxis stroke={TEXT_DIM} fontSize={11} />
            <Tooltip contentStyle={{ background: NAVY, border: `1px solid ${GOLD_DIM}`, fontFamily: 'monospace' }} />
            <Area type="monotone" dataKey="netWorth" stroke={GOLD} fill="url(#goldFade)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Sector allocation */}
      <div style={{ background: NAVY_LIGHT, border: `1px solid ${GOLD_DIM}44`, borderRadius: 4, padding: 16 }}>
        <div style={{ fontSize: 11, color: TEXT_DIM, textTransform: 'uppercase', marginBottom: 8 }}>Sector Allocation</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
          <ResponsiveContainer width={220} height={220}>
            <PieChart>
              <Pie
                data={data.sectorAllocation}
                dataKey="value"
                nameKey="sector"
                innerRadius={50}
                outerRadius={90}
                paddingAngle={2}
              >
                {data.sectorAllocation.map((entry, i) => (
                  <Cell key={entry.sector} fill={SECTOR_COLORS[i % SECTOR_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: NAVY, border: `1px solid ${GOLD_DIM}`, fontFamily: 'monospace' }} />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {data.sectorAllocation.map((entry, i) => (
              <div key={entry.sector} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <span style={{ width: 10, height: 10, background: SECTOR_COLORS[i % SECTOR_COLORS.length], display: 'inline-block', borderRadius: 2 }} />
                <span style={{ color: TEXT }}>{entry.sector}</span>
                <span style={{ color: TEXT_DIM }}>{entry.percent}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
