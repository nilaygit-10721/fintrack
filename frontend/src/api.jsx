import axios from "axios";

const API = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "https://fintrack-5s7p.onrender.com/api",
});

export const fetchPortfolio = () => API.get("/portfolio");
export const addPortfolioItem = (data) => API.post("/portfolio", data);
export const fetchStockQuote = (symbol) => API.get(`/stock/${symbol}`);
