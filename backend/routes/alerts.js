import express from "express";
import { requireAuth } from "../middleware/auth.js";
import Alert from "../models/Alert.js";
import { fetchStockPrice } from "../services/priceFetcher.js";
import { broadcastPriceUpdate } from "../server.js";

const router = express.Router();
router.use(requireAuth);

// List alerts
router.get("/", async (req, res) => {
  try {
    const rows = await Alert.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create alert
router.post("/", async (req, res) => {
  try {
    const { symbol, direction, price } = req.body;
    if (!symbol || !["above", "below"].includes(direction) || typeof price !== "number") {
      return res.status(400).json({ error: "Invalid payload" });
    }
    const doc = await Alert.create({ userId: req.userId, symbol: symbol.toUpperCase(), direction, price });
    res.json(doc);
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ error: "Duplicate alert" });
    res.status(500).json({ error: err.message });
  }
});

// Delete alert
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Alert.findOneAndDelete({ _id: id, userId: req.userId });
    if (!deleted) return res.status(404).json({ error: "Not found" });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Evaluate alerts now (called after price refresh or on cron)
router.post("/evaluate", async (req, res) => {
  try {
    const alerts = await Alert.find({ userId: req.userId, active: true });
    const bySymbol = alerts.reduce((m, a) => {
      if (!m.has(a.symbol)) m.set(a.symbol, []);
      m.get(a.symbol).push(a);
      return m;
    }, new Map());

    const triggered = [];
    for (const [symbol, list] of bySymbol.entries()) {
      const price = await fetchStockPrice(symbol);
      if (price == null) continue;
      for (const a of list) {
        if (a.direction === "above" && price >= a.price) {
          a.active = false;
          a.lastTriggeredAt = new Date();
          await a.save();
          triggered.push({ symbol, price, rule: `above ${a.price}` });
        } else if (a.direction === "below" && price <= a.price) {
          a.active = false;
          a.lastTriggeredAt = new Date();
          await a.save();
          triggered.push({ symbol, price, rule: `below ${a.price}` });
        }
      }
    }

    if (triggered.length > 0) {
      broadcastPriceUpdate({ alerts: triggered, at: new Date().toISOString() });
    }

    res.json({ triggered: triggered.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
