import axios from "axios";

// Fetch Stock Price using Alpha Vantage TIME_SERIES_DAILY API
export async function fetchStockPrice(symbol) {
  try {
    const apiKey = process.env.ALPHA_VANTAGE_API_KEY || 'demo';
    const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&apikey=${apiKey}`;
    
    const response = await axios.get(url);
    const data = response.data;

    // Check for API limit message
    if (data['Note'] || data['Error Message']) {
      console.warn('Alpha Vantage API limit reached or error:', data['Note'] || data['Error Message']);
      return null;
    }

    // TIME_SERIES_DAILY response format
    const timeSeries = data['Time Series (Daily)'];
    if (!timeSeries || Object.keys(timeSeries).length === 0) {
      return null;
    }

    // Get the most recent date (first key in the object)
    const dates = Object.keys(timeSeries).sort().reverse();
    const latestDate = dates[0];
    
    if (!latestDate) {
      return null;
    }

    const latestData = timeSeries[latestDate];
    const currentPrice = parseFloat(latestData['4. close']);
    
    return isNaN(currentPrice) ? null : currentPrice;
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
