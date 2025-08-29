import express from "express";
import axios from "axios";

const router = express.Router();

async function fetchFromAlphaVantage(symbol) {
  try {
    // Alpha Vantage API (free tier: 5 calls per minute, 500 per day)
    const apiKey = 'N8LKP5J8IYY6LG15' || 'demo';
    const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&apikey=${apiKey}`;
    
    const response = await axios.get(url);
    const data = response.data;

    // Check for API limit message
    if (data['Note'] || data['Error Message']) {
      throw new Error(data['Note'] || data['Error Message'] || 'API limit reached');
    }

    // TIME_SERIES_DAILY response format is different from GLOBAL_QUOTE
    const timeSeries = data['Time Series (Daily)'];
    if (!timeSeries || Object.keys(timeSeries).length === 0) {
      throw new Error("No data found for symbol");
    }

    // Get the most recent date (first key in the object)
    const dates = Object.keys(timeSeries).sort().reverse();
    const latestDate = dates[0];
    const previousDate = dates[1];

    if (!latestDate || !previousDate) {
      throw new Error("Insufficient data for change calculation");
    }

    const latestData = timeSeries[latestDate];
    const previousData = timeSeries[previousDate];

    const currentPrice = parseFloat(latestData['4. close']);
    const previousClose = parseFloat(previousData['4. close']);

    if (isNaN(currentPrice) || isNaN(previousClose)) {
      throw new Error("Invalid price data");
    }

    // Calculate change and percentage
    const change = Number((currentPrice - previousClose).toFixed(2));
    const changePercent = `${((change / previousClose) * 100).toFixed(2)}%`;

    return {
      symbol: symbol.toUpperCase(),
      price: currentPrice,
      change: change,
      changePercent: changePercent,
      lastUpdated: new Date().toLocaleTimeString(),
    };
  } catch (error) {
    console.error("Alpha Vantage API error:", error.message);
    throw error;
  }
}

// Get current stock price and change using Alpha Vantage
router.get("/:symbol", async (req, res) => {
  const { symbol } = req.params;
  try {
    const result = await fetchFromAlphaVantage(symbol);
    return res.json(result);
  } catch (err) {
    console.error("Stock fetch error:", err.message);
    return res.status(500).json({ 
      error: "Failed to fetch stock price",
      details: err.message 
    });
  }
});

export default router;
