import axios from "axios";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "https://fintrack-5s7p.onrender.com/api";
const API = axios.create({
  baseURL: API_BASE,
});

API.interceptors.request.use((config) => {
  const token = typeof window !== "undefined" ? localStorage.getItem("ft_token") : null;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const signup = (email, password) => API.post("/auth/signup", { email, password });
export const login = (email, password) => API.post("/auth/login", { email, password });

export const fetchPortfolio = () => API.get("/portfolio");
export const addPortfolioItem = (data) => API.post("/portfolio", data);
export const updatePortfolioItem = (id, data) => API.put(`/portfolio/${id}`, data);
export const deletePortfolioItem = (id) => API.delete(`/portfolio/${id}`);
export const fetchStockQuote = (symbol) => API.get(`/stock/${symbol}`);

export const openPriceStream = () => {
  const url = `${API_BASE.replace(/\/+$/, "")}/stream/prices`;
  const token = typeof window !== "undefined" ? localStorage.getItem("ft_token") : null;
  const es = new EventSource(token ? `${url}?token=${encodeURIComponent(token)}` : url);
  return es;
};

// Market extras
export const fetchProfile = (symbol) => API.get(`/market/profile/${symbol}`);
export const fetchNews = (symbol, limit = 10) => API.get(`/market/news/${symbol}?limit=${limit}`);
export const fetchShortQuote = (symbol) => API.get(`/market/quote/${symbol}`);

// Watchlist
export const getWatchlist = () => API.get("/watchlist");
export const addToWatchlist = (symbol) => API.post("/watchlist", { symbol });
export const removeFromWatchlist = (id) => API.delete(`/watchlist/${id}`);

// Snapshots
export const upsertTodaySnapshot = (payload) => API.post("/snapshots/today", payload);
export const fetchSnapshots = (limit = 30) => API.get(`/snapshots?limit=${limit}`);

// Alerts
export const listAlerts = () => API.get("/alerts");
export const createAlert = (payload) => API.post("/alerts", payload);
export const deleteAlert = (id) => API.delete(`/alerts/${id}`);
export const evaluateAlerts = () => API.post("/alerts/evaluate");
