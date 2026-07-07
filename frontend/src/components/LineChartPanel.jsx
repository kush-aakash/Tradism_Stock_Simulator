import React from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function LineChartPanel({ data, dataKey = 'p', timeKey = 't', color = '#e8b34c', height = 240 }) {
  if (!data || data.length < 2) {
    return (
      <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
        Gathering price history&hellip;
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#1a2540" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey={timeKey}
          tickFormatter={formatTime}
          stroke="#4c5975"
          fontSize={11}
          fontFamily="IBM Plex Mono"
          tickLine={false}
          axisLine={{ stroke: '#223154' }}
          minTickGap={40}
        />
        <YAxis
          stroke="#4c5975"
          fontSize={11}
          fontFamily="IBM Plex Mono"
          tickLine={false}
          axisLine={false}
          domain={['auto', 'auto']}
          width={70}
          tickFormatter={(v) => `$${v.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
        />
        <Tooltip
          contentStyle={{
            background: '#182238',
            border: '1px solid #223154',
            borderRadius: 8,
            fontFamily: 'IBM Plex Mono',
            fontSize: 12,
          }}
          labelFormatter={formatTime}
          formatter={(v) => [`$${Number(v).toLocaleString(undefined, { maximumFractionDigits: 4 })}`, 'Price']}
        />
        <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
