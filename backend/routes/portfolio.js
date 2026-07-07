const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { computeNetWorth } = require('../services/tradeEngine');

const router = express.Router();
router.use(requireAuth);

// GET /api/portfolio - current cash, holdings and total net worth
router.get('/', (req, res) => {
  try {
    const snapshot = computeNetWorth(req.userId);
    res.json(snapshot);
  } catch (err) {
    console.error('GET /api/portfolio failed:', err);
    res.status(500).json({ error: 'Failed to load portfolio' });
  }
});

// GET /api/portfolio/history - net worth over time, for the analytics chart
router.get('/history', (req, res) => {
  try {
    const rows = db
      .prepare('SELECT net_worth, recorded_at FROM net_worth_history WHERE user_id = ? ORDER BY recorded_at ASC')
      .all(req.userId);
    res.json({ history: rows });
  } catch (err) {
    console.error('GET /api/portfolio/history failed:', err);
    res.status(500).json({ error: 'Failed to load portfolio history' });
  }
});

// Records a net worth snapshot every 5 minutes for every user with activity.
// Called from server.js on an interval.
// IMPORTANT: this runs inside a raw setInterval with nothing else catching
// errors above it, so a single user's failure must never escape this loop —
// an uncaught throw here would crash the entire Node process for everyone.
function recordSnapshots() {
  let users;
  try {
    users = db.prepare('SELECT id FROM users').all();
  } catch (err) {
    console.error('recordSnapshots: failed to load users, skipping this cycle:', err);
    return;
  }

  const insert = db.prepare('INSERT INTO net_worth_history (user_id, net_worth) VALUES (?, ?)');
  for (const u of users) {
    try {
      const { netWorth } = computeNetWorth(u.id);
      insert.run(u.id, netWorth);
    } catch (err) {
      console.error(`recordSnapshots: failed for user ${u.id}, skipping this user:`, err);
    }
  }
}

module.exports = router;
module.exports.recordSnapshots = recordSnapshots;
