const BASE = '/api';

function getToken() {
  return localStorage.getItem('tradesim_token');
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export const api = {
  signup: (payload) => request('/auth/signup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),

  getQuotes: () => request('/market/quotes'),
  getHistory: (assetType, symbol) => request(`/market/history/${assetType}/${symbol}`),

  getPortfolio: () => request('/portfolio'),
  getPortfolioHistory: () => request('/portfolio/history'),

  placeOrder: (payload) => request('/orders', { method: 'POST', body: JSON.stringify(payload) }),
  getOrders: () => request('/orders'),
  getTransactions: () => request('/orders/transactions'),
  cancelOrder: (id) => request(`/orders/${id}`, { method: 'DELETE' }),
};

export { getToken };
