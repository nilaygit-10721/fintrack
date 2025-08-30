import axios from "axios";

// Simple in-memory cache for prices
const priceCache = new Map(); // key: symbol, value: { price, expiresAt }
const DEFAULT_TTL_MS = 60 * 1000; // 60s TTL by default

function getCachedPrice(symbol) {
  const entry = priceCache.get(symbol);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    priceCache.delete(symbol);
    return null;
  }
  return entry.price ?? null;
}

function setCachedPrice(symbol, price, ttlMs = DEFAULT_TTL_MS) {
  priceCache.set(symbol, { price, expiresAt: Date.now() + ttlMs });
}

// Fetch Stock Price using Alpha Vantage TIME_SERIES_DAILY API with caching
export async function fetchStockPrice(symbol) {
  try {
    const cached = getCachedPrice(symbol);
    if (cached != null) return cached;

    const apiKey = process.env.ALPHA_VANTAGE_API_KEY || 'demo';
    const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&apikey=${apiKey}`;
    
    const response = await axios.get(url);
    const data = response.data;

    if (data['Note'] || data['Error Message']) {
      console.warn('Alpha Vantage API limit reached or error:', data['Note'] || data['Error Message']);
      return null;
    }

    const timeSeries = data['Time Series (Daily)'];
    if (!timeSeries || Object.keys(timeSeries).length === 0) {
      return null;
    }

    const dates = Object.keys(timeSeries).sort().reverse();
    const latestDate = dates[0];
    if (!latestDate) return null;

    const latestData = timeSeries[latestDate];
    const currentPrice = parseFloat(latestData['4. close']);
    const price = isNaN(currentPrice) ? null : currentPrice;

    if (price != null) setCachedPrice(symbol, price);
    return price;
  } catch (err) {
    console.error("Alpha Vantage price fetch error:", err.message);
    return null;
  }
}

// Fetch Mutual Fund NAV (from MF API)
export async function fetchMFNav(code) {
  try {
    const url = `https://api.mfapi.in/mf/${code}`;
    const res = await axios.get(url);
    return parseFloat(res.data.data[0].nav);
  } catch (err) {
    console.error("Error fetching MF NAV:", err.message);
    return null;
  }
}
