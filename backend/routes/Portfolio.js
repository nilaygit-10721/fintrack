import express from "express";
import Portfolio from "../models/Portfolio.js";
import { fetchStockPrice, fetchMFNav } from "../services/priceFetcher.js";
import { broadcastPriceUpdate } from "../server.js";
import { requireAuth } from "../middleware/auth.js";
const router = express.Router();

// All routes below require auth
router.use(requireAuth);

// Get all portfolio items for the current user
router.get("/", async (req, res) => {
  try {
    const data = await Portfolio.find({ userId: req.userId });

    let totalInvestment = 0;
    let totalCurrentValue = 0;

    const updatedData = await Promise.all(
      data.map(async (item) => {
        // --- Fetch latest price ---
        let currentPrice = item.currentPrice;
        if (item.fundType === "MF") {
          currentPrice = await fetchMFNav("120503"); // Example MF code
        } else {
          currentPrice = await fetchStockPrice(item.symbol);
        }

        // --- Calculations ---
        const invested =
          item.shares * item.purchasePrice || item.nav * item.shares;
        const currentValue =
          item.shares * currentPrice || item.nav * currentPrice;
        const gainLoss = currentValue - invested;
        const gainLossPercent = ((gainLoss / invested) * 100).toFixed(2);

        // --- Update totals ---
        totalInvestment += invested;
        totalCurrentValue += currentValue;

        return {
          ...item._doc,
          currentPrice,
          invested,
          currentValue,
          gainLoss,
          gainLossPercent,
        };
      })
    );

    // --- Portfolio Summary ---
    const portfolioSummary = {
      totalInvestment,
      totalCurrentValue,
      overallGainLoss: totalCurrentValue - totalInvestment,
      overallGainLossPercent: (
        ((totalCurrentValue - totalInvestment) / totalInvestment) *
        100
      ).toFixed(2),
    };

    // Broadcast snapshot to SSE clients
    broadcastPriceUpdate({ portfolio: updatedData, summary: portfolioSummary });

    res.json({ portfolio: updatedData, summary: portfolioSummary });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add a new portfolio item
router.post("/", async (req, res) => {
  try {
    const newItem = new Portfolio({ ...req.body, userId: req.userId });
    const saved = await newItem.save();
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update a portfolio item
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await Portfolio.findOneAndUpdate(
      { _id: id, userId: req.userId },
      req.body,
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: "Item not found" });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a portfolio item
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Portfolio.findOneAndDelete({ _id: id, userId: req.userId });
    if (!deleted) return res.status(404).json({ error: "Item not found" });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
