import React, { useEffect, useState } from 'react';
import { api } from '../api';
import './TickerTape.css';

export default function TickerTape() {
  const [quotes, setQuotes] = useState([]);

  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const data = await api.getQuotes();
        if (alive) setQuotes(data.quotes);
      } catch {
        /* ticker keeps last-known values on transient errors */
      }
    }
    poll();
    const id = setInterval(poll, 4000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (quotes.length === 0) return <div className="ticker-tape" aria-hidden="true" />;

  // Duplicate the list so the CSS marquee can loop seamlessly.
  const items = [...quotes, ...quotes];

  return (
    <div className="ticker-tape" role="marquee" aria-label="Live market prices">
      <div className="ticker-track">
        {items.map((q, i) => (
          <span className="ticker-item" key={`${q.symbol}-${i}`}>
            <span className="ticker-symbol">{q.symbol}</span>
            <span className="mono ticker-price">
              {q.assetType === 'crypto' && q.price < 10
                ? q.price.toFixed(4)
                : q.price.toFixed(2)}
            </span>
            <span className={`mono ticker-change ${q.changePct >= 0 ? 'up' : 'down'}`}>
              {q.changePct >= 0 ? '▲' : '▼'} {Math.abs(q.changePct).toFixed(2)}%
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
