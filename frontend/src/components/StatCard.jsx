import React from 'react';
import './StatCard.css';

export default function StatCard({ label, value, sublabel, tone }) {
  return (
    <div className="card stat-card">
      <div className="stat-label">{label}</div>
      <div className={`mono stat-value ${tone ? tone : ''}`}>{value}</div>
      {sublabel && <div className={`mono stat-sublabel ${tone ? tone : ''}`}>{sublabel}</div>}
    </div>
  );
}
