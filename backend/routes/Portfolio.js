import express from "express";
import Portfolio from "../models/Portfolio.js";
import { fetchStockPrice, fetchMFNav } from "../services/priceFetcher.js";
const router = express.Router();

// Get all portfolio items
router.get("/", async (req, res) => {
  try {
    const data = await Portfolio.find();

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

    res.json({ portfolio: updatedData, summary: portfolioSummary });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add a new portfolio item
router.post("/", async (req, res) => {
  try {
    const newItem = new Portfolio(req.body);
    const saved = await newItem.save();
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
