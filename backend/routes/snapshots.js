import express from "express";
import { requireAuth } from "../middleware/auth.js";
import Snapshot from "../models/Snapshot.js";

const router = express.Router();
router.use(requireAuth);

// Upsert today's snapshot (useful after price refresh)
router.post("/today", async (req, res) => {
  try {
    const { totalInvestment, totalCurrentValue } = req.body;
    if (typeof totalInvestment !== "number" || typeof totalCurrentValue !== "number") {
      return res.status(400).json({ error: "Invalid numbers" });
    }
    const date = new Date().toISOString().slice(0, 10);
    const doc = await Snapshot.findOneAndUpdate(
      { userId: req.userId, date },
      { totalInvestment, totalCurrentValue },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json(doc);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// List recent snapshots
router.get("/", async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || "30", 10), 365);
    const rows = await Snapshot.find({ userId: req.userId }).sort({ date: 1 }).limit(limit);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
