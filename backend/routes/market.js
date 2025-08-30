import express from "express";
import axios from "axios";

const router = express.Router();
const FMP_API_KEY = process.env.FMP_API_KEY || "demo";

// Company profile
router.get("/profile/:symbol", async (req, res) => {
  try {
    const { symbol } = req.params;
    const url = `https://financialmodelingprep.com/api/v3/profile/${encodeURIComponent(symbol)}?apikey=${FMP_API_KEY}`;
    const { data } = await axios.get(url);
    if (!Array.isArray(data) || data.length === 0) {
      return res.status(404).json({ error: "No profile found" });
    }
    res.json(data[0]);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

// Company news
router.get("/news/:symbol", async (req, res) => {
  try {
    const { symbol } = req.params;
    const limit = Math.min(parseInt(req.query.limit || "10", 10), 50);
    const url = `https://financialmodelingprep.com/api/v3/stock_news?tickers=${encodeURIComponent(symbol)}&limit=${limit}&apikey=${FMP_API_KEY}`;
    const { data } = await axios.get(url);
    res.json(Array.isArray(data) ? data : []);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch news" });
  }
});

// Lightweight quote using FMP quote-short
router.get("/quote/:symbol", async (req, res) => {
  try {
    const { symbol } = req.params;
    const url = `https://financialmodelingprep.com/api/v3/quote-short/${encodeURIComponent(symbol)}?apikey=${FMP_API_KEY}`;
    const { data } = await axios.get(url);
    if (!Array.isArray(data) || data.length === 0) {
      return res.status(404).json({ error: "No quote found" });
    }
    const q = data[0];
    res.json({ symbol: q.symbol, price: q.price, volume: q.volume, lastUpdated: new Date().toLocaleTimeString() });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch quote" });
  }
});

export default router;
