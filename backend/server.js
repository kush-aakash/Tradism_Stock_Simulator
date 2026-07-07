require('dotenv').config();
const express = require('express');
const cors = require('cors');

// Safety net: this app runs several background setInterval loops (price ticks,
// limit-order matching, net-worth snapshots). An uncaught exception inside any
// of them would otherwise crash the entire Node process for every user. Each
// loop is now guarded individually (see routes/portfolio.js, services/*.js),
// but this is a last line of defense for anything still missed.
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception (server kept running):', err);
});
process.on('unhandledRejection', (err) => {
  console.error('Unhandled promise rejection (server kept running):', err);
});

const authRoutes = require('./routes/auth');
const marketRoutes = require('./routes/market');
const orderRoutes = require('./routes/orders');
const portfolioRoutes = require('./routes/portfolio');
const portfolioAnalyticsRouter = require('./routes/portfolioAnalytics');
const { requireAuth } = require('./middleware/auth');
const { seedDemoAccount } = require('./seed');

seedDemoAccount();

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

app.use('/api/auth', authRoutes);
app.use('/api/market', marketRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/analytics', requireAuth, portfolioAnalyticsRouter);

// Snapshot everyone's net worth every 5 minutes so the portfolio chart has data points.
setInterval(portfolioRoutes.recordSnapshots, 5 * 60 * 1000);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`TradeSimulator API listening on http://localhost:${PORT}`);
});