import express from "express";
import { requireAuth } from "../middleware/auth.js";
import Watchlist from "../models/Watchlist.js";
import axios from "axios";

const router = express.Router();
const FMP_API_KEY = process.env.FMP_API_KEY || "demo";

router.use(requireAuth);

// Get watchlist with short quote
router.get("/", async (req, res) => {
  try {
    const rows = await Watchlist.find({ userId: req.userId }).lean();
    const symbols = rows.map((r) => r.symbol);
    if (symbols.length === 0) return res.json([]);

    const url = `https://financialmodelingprep.com/api/v3/quote-short/${symbols.join(",")}?apikey=${FMP_API_KEY}`;
    const { data } = await axios.get(url);
    const quoteMap = new Map((data || []).map((q) => [q.symbol, q]));

    const hydrated = rows.map((r) => ({
      _id: r._id,
      symbol: r.symbol,
      price: quoteMap.get(r.symbol)?.price ?? null,
      volume: quoteMap.get(r.symbol)?.volume ?? null,
      createdAt: r.createdAt,
    }));
    res.json(hydrated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add to watchlist
router.post("/", async (req, res) => {
  try {
    const { symbol } = req.body;
    if (!symbol) return res.status(400).json({ error: "symbol required" });
    const doc = await Watchlist.create({ userId: req.userId, symbol: symbol.toUpperCase() });
    res.json(doc);
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ error: "Already in watchlist" });
    res.status(500).json({ error: err.message });
  }
});

// Remove from watchlist
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Watchlist.findOneAndDelete({ _id: id, userId: req.userId });
    if (!deleted) return res.status(404).json({ error: "Not found" });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
