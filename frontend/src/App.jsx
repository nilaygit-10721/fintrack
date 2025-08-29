import { useEffect, useState, useCallback, useRef } from "react";
import { fetchPortfolio, addPortfolioItem, fetchStockQuote } from "./api";

function App() {
  const [portfolio, setPortfolio] = useState([]);
  const [summary, setSummary] = useState({});
  const [form, setForm] = useState({
    symbol: "",
    shares: "",
    purchasePrice: "",
  });
  const [lastUpdated, setLastUpdated] = useState(null);

  // Stock lookup state
  const [lookupSymbol, setLookupSymbol] = useState("");
  const [debouncedLookupSymbol, setDebouncedLookupSymbol] = useState("");
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState(null);

  // Use refs to store interval IDs for proper cleanup
  const portfolioIntervalRef = useRef(null);
  const quoteIntervalRef = useRef(null);

  // Debounce the lookup input by 500ms
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setDebouncedLookupSymbol(lookupSymbol);
    }, 500);
    return () => clearTimeout(timeoutId);
  }, [lookupSymbol]);

  // Fetch data on load
  useEffect(() => {
    loadPortfolio();
  }, []);

  // Poll for updates every 2 minutes (reduced from 60s to prevent memory issues)
  useEffect(() => {
    portfolioIntervalRef.current = setInterval(() => {
      loadPortfolio();
    }, 120000); // 2 minutes

    return () => {
      if (portfolioIntervalRef.current) {
        clearInterval(portfolioIntervalRef.current);
        portfolioIntervalRef.current = null;
      }
    };
  }, []);

  // Poll quote every 2 minutes when a debounced symbol is active (reduced from 30s)
  useEffect(() => {
    if (!debouncedLookupSymbol) {
      // Clear any existing quote interval
      if (quoteIntervalRef.current) {
        clearInterval(quoteIntervalRef.current);
        quoteIntervalRef.current = null;
      }
      return;
    }

    const fetchQuote = async () => {
      try {
        const { data } = await fetchStockQuote(debouncedLookupSymbol);
        setQuote(data);
        setQuoteError(null);
      } catch (e) {
        setQuote(null);
        setQuoteError("Failed to fetch quote");
      }
    };

    // Fetch immediately
    fetchQuote();
    
    // Set up interval for subsequent fetches
    quoteIntervalRef.current = setInterval(fetchQuote, 120000); // 2 minutes

    return () => {
      if (quoteIntervalRef.current) {
        clearInterval(quoteIntervalRef.current);
        quoteIntervalRef.current = null;
      }
    };
  }, [debouncedLookupSymbol]);

  // Cleanup function for component unmount
  useEffect(() => {
    return () => {
      if (portfolioIntervalRef.current) {
        clearInterval(portfolioIntervalRef.current);
        portfolioIntervalRef.current = null;
      }
      if (quoteIntervalRef.current) {
        clearInterval(quoteIntervalRef.current);
        quoteIntervalRef.current = null;
      }
    };
  }, []);

  const loadPortfolio = useCallback(async () => {
    try {
      const { data } = await fetchPortfolio();
      setPortfolio(data.portfolio || []);
      setSummary(data.summary || {});
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      console.error("Error loading portfolio", err);
      // Don't crash the app on error
      setPortfolio([]);
      setSummary({});
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await addPortfolioItem(form);
      setForm({ symbol: "", shares: "", purchasePrice: "" });
      loadPortfolio();
    } catch (err) {
      console.error("Error adding portfolio item:", err);
      // Show error to user without crashing
      alert("Failed to add portfolio item. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <h1 className="text-3xl font-bold text-center mb-6">📊 FinTrackr</h1>

      {/* Refresh + Last Updated */}
      <div className="flex justify-between items-center mb-4">
        <button
          onClick={loadPortfolio}
          className="bg-green-600 text-white px-4 py-2 rounded shadow hover:bg-green-700"
        >
          🔄 Refresh Prices
        </button>
        <span className="text-sm text-gray-600">
          Last Updated: {lastUpdated || "--"}
        </span>
      </div>

      {/* Stock Lookup */}
      <div className="bg-white shadow-md rounded p-4 mb-6">
        <h2 className="text-lg font-semibold mb-3">🔎 Stock Lookup</h2>
        <div className="flex gap-4 items-center">
          <input
            type="text"
            placeholder="Enter symbol (e.g. AAPL)"
            value={lookupSymbol}
            onChange={(e) => setLookupSymbol(e.target.value.trim().toUpperCase())}
            className="border p-2 rounded flex-1"
          />
        </div>
        {quote && (
          <div className="mt-3 text-sm">
            <div className="flex gap-6">
              <div>
                <span className="font-semibold">Symbol:</span> {quote.symbol}
              </div>
              <div>
                <span className="font-semibold">Price:</span> ₹{quote.price?.toFixed?.(2) ?? quote.price}
              </div>
              <div className={quote.change >= 0 ? "text-green-600" : "text-red-600"}>
                <span className="font-semibold">Change:</span> {quote.change} ({quote.changePercent})
              </div>
              <div>
                <span className="font-semibold">Updated:</span> {quote.lastUpdated}
              </div>
            </div>
          </div>
        )}
        {quoteError && <div className="mt-3 text-red-600 text-sm">{quoteError}</div>}
      </div>

      {/* Add Stock Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white shadow-md rounded p-4 mb-6 flex gap-4"
      >
        <input
          type="text"
          placeholder="Symbol (e.g. SBIN)"
          value={form.symbol}
          onChange={(e) => setForm({ ...form, symbol: e.target.value })}
          className="border p-2 rounded flex-1"
          required
        />
        <input
          type="number"
          placeholder="Shares"
          value={form.shares}
          onChange={(e) => setForm({ ...form, shares: e.target.value })}
          className="border p-2 rounded flex-1"
          required
        />
        <input
          type="number"
          placeholder="Purchase Price"
          value={form.purchasePrice}
          onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
          className="border p-2 rounded flex-1"
          required
        />
        <button className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
          Add
        </button>
      </form>

      {/* Portfolio Table */}
      <div className="overflow-x-auto">
        <table className="table-auto w-full bg-white shadow-md rounded">
          <thead>
            <tr className="bg-gray-200">
              <th className="px-4 py-2">Symbol</th>
              <th className="px-4 py-2">Shares</th>
              <th className="px-4 py-2">Purchase Price</th>
              <th className="px-4 py-2">Current Price</th>
              <th className="px-4 py-2">Daily Change</th>
              <th className="px-4 py-2">Invested</th>
              <th className="px-4 py-2">Current Value</th>
              <th className="px-4 py-2">Gain/Loss</th>
              <th className="px-4 py-2">%</th>
            </tr>
          </thead>
          <tbody>
            {portfolio.map((item) => (
              <tr key={item._id} className="text-center border-t">
                <td className="px-4 py-2 font-semibold">{item.symbol}</td>
                <td className="px-4 py-2">{item.shares}</td>
                <td className="px-4 py-2">₹{item.purchasePrice}</td>
                <td className="px-4 py-2">
                  ₹{item.currentPrice?.toFixed(2) ?? "--"}
                </td>
                <td
                  className={`px-4 py-2 font-bold ${
                    item.dailyChange >= 0 ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {item.dailyChange
                    ? `${item.dailyChange} (${item.dailyChangePercent})`
                    : "--"}
                </td>
                <td className="px-4 py-2">₹{item.invested}</td>
                <td className="px-4 py-2">₹{item.currentValue}</td>
                <td
                  className={`px-4 py-2 font-bold ${
                    item.gainLoss >= 0 ? "text-green-600" : "text-red-600"
                  }`}
                >
                  ₹{item.gainLoss !== null ? item.gainLoss.toFixed(2) : "0.00"}
                </td>
                <td
                  className={`px-4 py-2 font-bold ${
                    item.gainLossPercent >= 0
                      ? "text-green-600"
                      : "text-red-600"
                  }`}
                >
                  {item.gainLossPercent ?? "0.00"}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Portfolio Summary */}
      <div className="bg-white shadow-md rounded p-4 mt-6">
        <h2 className="text-xl font-bold mb-2">Summary</h2>
        <p>💰 Total Investment: ₹{summary.totalInvestment || 0}</p>
        <p>📈 Current Value: ₹{summary.totalCurrentValue || 0}</p>
        <p
          className={`font-bold ${
            (summary.overallGainLoss || 0) >= 0 ? "text-green-600" : "text-red-600"
          }`}
        >
          📊 Overall Gain/Loss: ₹{summary.overallGainLoss || 0} (
          {summary.overallGainLossPercent || "0.00"}%)
        </p>
      </div>
    </div>
  );
}

export default App;
