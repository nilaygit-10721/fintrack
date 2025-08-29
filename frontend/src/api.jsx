import axios from "axios";

const API = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api",
});

export const fetchPortfolio = () => API.get("/portfolio");
export const addPortfolioItem = (data) => API.post("/portfolio", data);
export const fetchStockQuote = (symbol) => API.get(`/stock/${symbol}`);
