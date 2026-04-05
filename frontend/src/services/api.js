import axios from 'axios';

const API_BASE = process.env.REACT_APP_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle token expiration globally
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// ─── Auth ──────────────────────────────────────────────────────────────────────
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/profile', data),
  changePassword: (data) => api.put('/auth/change-password', data),
};

// ─── Expenses ─────────────────────────────────────────────────────────────────
export const expensesAPI = {
  getAll: (params) => api.get('/expenses', { params }),
  getOne: (id) => api.get(`/expenses/${id}`),
  create: (data) => api.post('/expenses', data),
  update: (id, data) => api.put(`/expenses/${id}`, data),
  delete: (id) => api.delete(`/expenses/${id}`),
  getDashboard: (month, trendMonths, trendStart, trendEnd) =>
    api.get('/expenses/stats/dashboard', { params: { month, trendMonths, trendStart, trendEnd } }),
  getPeriodStats: () => api.get('/expenses/stats/period'),
};

// ─── Budgets ──────────────────────────────────────────────────────────────────
export const budgetsAPI = {
  getAll: (month) => api.get('/budgets', { params: { month } }),
  set: (data) => api.post('/budgets', data),
  setMonthlyLimit: (limit) => api.put('/budgets/monthly-limit', { limit }),
  delete: (category, month) => api.delete(`/budgets/${category}/${month}`),
};

// ─── AI ───────────────────────────────────────────────────────────────────────
export const aiAPI = {
  getInsights: (month) => api.get('/ai/insights', { params: { month } }),
  categorize: (description) => api.post('/ai/categorize', { description }),
};

// ─── Statements ───────────────────────────────────────────────────────────────
export const statementsAPI = {
  upload: (formData, onUploadProgress) =>
    api.post('/statements/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
      timeout: 120000, // 2 min — AI parsing can be slow
    }),
  getAll: ()    => api.get('/statements'),
  getOne: (id)  => api.get(`/statements/${id}`),
  delete: (id)  => api.delete(`/statements/${id}`),
};

export default api;
