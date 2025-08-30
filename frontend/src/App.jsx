import { useEffect, useState, useCallback, useRef } from "react";
import { fetchPortfolio, addPortfolioItem, fetchStockQuote, openPriceStream, deletePortfolioItem, signup, login, fetchProfile, fetchNews, fetchShortQuote, getWatchlist, addToWatchlist, removeFromWatchlist, fetchSnapshots, upsertTodaySnapshot, listAlerts, createAlert, deleteAlert, evaluateAlerts } from "./api";

function App() {
  const [portfolio, setPortfolio] = useState([]);
  const [summary, setSummary] = useState({});
  const [form, setForm] = useState({
    symbol: "",
    shares: "",
    purchasePrice: "",
  });
  const [lastUpdated, setLastUpdated] = useState(null);

  // Auth state
  const [token, setToken] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("ft_token") : null));
  const [authMode, setAuthMode] = useState("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState(null);

  // Stock lookup state
  const [lookupSymbol, setLookupSymbol] = useState("");
  const [debouncedLookupSymbol, setDebouncedLookupSymbol] = useState("");
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState(null);

  // Extra market data
  const [profile, setProfile] = useState(null);
  const [shortQuote, setShortQuote] = useState(null);
  const [news, setNews] = useState([]);
  const [infoError, setInfoError] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Watchlist
  const [watchlist, setWatchlist] = useState([]);
  const [watchSymbol, setWatchSymbol] = useState("");
  const [watchError, setWatchError] = useState(null);

  // Snapshots & chart
  const [snapshots, setSnapshots] = useState([]);

  // Alerts
  const [alerts, setAlerts] = useState([]);
  const [alertSymbol, setAlertSymbol] = useState("");
  const [alertDirection, setAlertDirection] = useState("above");
  const [alertPrice, setAlertPrice] = useState("");
  const [alertNotice, setAlertNotice] = useState(null);

  // Use refs to store interval IDs for proper cleanup
  const portfolioIntervalRef = useRef(null);
  const quoteIntervalRef = useRef(null);
  const sseRef = useRef(null);
  const watchlistIntervalRef = useRef(null);

  // Number formatting helpers
  const formatCurrency = (n) => {
    const num = Number(n || 0);
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(num);
  };
  const formatNumber = (n) => new Intl.NumberFormat("en-IN").format(Number(n || 0));

  // Debounce the lookup input by 500ms
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setDebouncedLookupSymbol(lookupSymbol);
    }, 500);
    return () => clearTimeout(timeoutId);
  }, [lookupSymbol]);

  // Auth submit
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    try {
      setAuthError(null);
      const res = authMode === "signup" ? await signup(authEmail, authPassword) : await login(authEmail, authPassword);
      const t = res.data?.token;
      if (t) {
        localStorage.setItem("ft_token", t);
        setToken(t);
        setAuthEmail("");
        setAuthPassword("");
        loadPortfolio();
        loadWatchlist();
        loadSnapshots();
        loadAlerts();
      } else {
        setAuthError("No token returned");
      }
    } catch (err) {
      setAuthError(err?.response?.data?.error || "Authentication failed");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("ft_token");
    setToken(null);
    setPortfolio([]);
    setSummary({});
    setWatchlist([]);
    setSnapshots([]);
    setAlerts([]);
  };

  // Fetch data on load if authenticated
  useEffect(() => {
    if (token) {
      loadPortfolio();
      loadWatchlist();
      loadSnapshots();
      loadAlerts();
    }
  }, [token]);

  // Connect to SSE for live portfolio updates and alerts
  useEffect(() => {
    if (!token) return;
    try {
      const es = openPriceStream();
      sseRef.current = es;
      es.onmessage = (evt) => {
        if (!evt?.data) return;
        try {
          const payload = JSON.parse(evt.data);
          if (payload?.portfolio && payload?.summary) {
            setPortfolio(payload.portfolio);
            setSummary(payload.summary);
            setLastUpdated(new Date().toLocaleTimeString());
          }
          if (payload?.alerts && payload.alerts.length) {
            setAlertNotice(`${payload.alerts.length} alert(s) triggered`);
            // Refresh alerts list to reflect status
            loadAlerts();
          }
        } catch (_) {}
      };
      es.addEventListener("ping", () => {});
      es.onerror = () => {
        es.close();
        sseRef.current = null;
      };
      return () => {
        es.close();
        sseRef.current = null;
      };
    } catch (_) {}
  }, [token]);

  // Poll for updates every 2 minutes (kept as backup)
  useEffect(() => {
    if (!token) return;
    portfolioIntervalRef.current = setInterval(() => {
      loadPortfolio();
    }, 120000);

    return () => {
      if (portfolioIntervalRef.current) {
        clearInterval(portfolioIntervalRef.current);
        portfolioIntervalRef.current = null;
      }
    };
  }, [token]);

  // Watchlist: load and refresh
  const loadWatchlist = useCallback(async () => {
    try {
      setWatchError(null);
      const { data } = await getWatchlist();
      setWatchlist(Array.isArray(data) ? data : []);
    } catch (err) {
      setWatchError("Failed to load watchlist (are you logged in?)");
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    loadWatchlist();
    watchlistIntervalRef.current = setInterval(loadWatchlist, 120000);
    return () => {
      if (watchlistIntervalRef.current) {
        clearInterval(watchlistIntervalRef.current);
        watchlistIntervalRef.current = null;
      }
    };
  }, [token, loadWatchlist]);

  // Snapshots
  const loadSnapshots = useCallback(async () => {
    try {
      const { data } = await fetchSnapshots(60);
      setSnapshots(Array.isArray(data) ? data : []);
    } catch (_) {}
  }, []);

  // Alerts
  const loadAlerts = useCallback(async () => {
    try {
      const { data } = await listAlerts();
      setAlerts(Array.isArray(data) ? data : []);
    } catch (_) {}
  }, []);

  // Poll quote every 2 minutes when a debounced symbol is active
  useEffect(() => {
    if (!debouncedLookupSymbol) {
      if (quoteIntervalRef.current) {
        clearInterval(quoteIntervalRef.current);
        quoteIntervalRef.current = null;
      }
      setProfile(null);
      setShortQuote(null);
      setNews([]);
      return;
    }

    const fetchQ = async () => {
      try {
        const { data } = await fetchStockQuote(debouncedLookupSymbol);
        setQuote(data);
        setQuoteError(null);
      } catch (e) {
        setQuote(null);
        setQuoteError("Failed to fetch quote");
      }
    };

    const fetchExtras = async () => {
      try {
        setInfoError(null);
        const [pRes, sqRes, nRes] = await Promise.all([
          fetchProfile(debouncedLookupSymbol),
          fetchShortQuote(debouncedLookupSymbol),
          fetchNews(debouncedLookupSymbol, 8),
        ]);
        setProfile(pRes.data || null);
        setShortQuote(sqRes.data || null);
        setNews(Array.isArray(nRes.data) ? nRes.data : []);
      } catch (e) {
        setInfoError("Some market info unavailable");
      }
    };

    fetchQ();
    fetchExtras();
    quoteIntervalRef.current = setInterval(() => {
      fetchQ();
      fetchExtras();
    }, 120000);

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
      if (watchlistIntervalRef.current) {
        clearInterval(watchlistIntervalRef.current);
        watchlistIntervalRef.current = null;
      }
      if (sseRef.current) {
        sseRef.current.close();
        sseRef.current = null;
      }
    };
  }, []);

  const loadPortfolio = useCallback(async () => {
    try {
      const { data } = await fetchPortfolio();
      setPortfolio(data.portfolio || []);
      setSummary(data.summary || {});
      setLastUpdated(new Date().toLocaleTimeString());
      // Upsert today's snapshot and refresh list
      if (data?.summary) {
        await upsertTodaySnapshot({
          totalInvestment: data.summary.totalInvestment || 0,
          totalCurrentValue: data.summary.totalCurrentValue || 0,
        });
        loadSnapshots();
      }
      // Evaluate alerts on refresh
      evaluateAlerts();
    } catch (err) {
      setPortfolio([]);
      setSummary({});
    }
  }, [loadSnapshots]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await addPortfolioItem(form);
      setForm({ symbol: "", shares: "", purchasePrice: "" });
      loadPortfolio();
    } catch (err) {
      alert("Failed to add portfolio item. Please try again.");
    }
  };

  const handleDelete = async (id) => {
    try {
      await deletePortfolioItem(id);
      loadPortfolio();
    } catch (err) {
      alert("Failed to delete item.");
    }
  };

  const addWatch = async () => {
    if (!watchSymbol) return;
    try {
      setWatchError(null);
      await addToWatchlist(watchSymbol.trim().toUpperCase());
      setWatchSymbol("");
      loadWatchlist();
    } catch (err) {
      setWatchError(err?.response?.data?.error || "Failed to add to watchlist");
    }
  };

  const removeWatch = async (id) => {
    try {
      await removeFromWatchlist(id);
      loadWatchlist();
    } catch (err) {
      setWatchError("Failed to remove from watchlist");
    }
  };

  // Derived data for visualization
  const totalValue = portfolio.reduce((acc, p) => acc + (p.currentValue || 0), 0);
  const allocation = portfolio.map((p) => ({
    symbol: p.symbol,
    value: p.currentValue || 0,
    percent: totalValue ? ((p.currentValue || 0) / totalValue) * 100 : 0,
  }));
  const topGains = [...portfolio]
    .map((p) => ({ symbol: p.symbol, gain: p.gainLoss || 0 }))
    .sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain))
    .slice(0, 5);

  // Basic line chart path from snapshots
  const chartWidth = 600;
  const chartHeight = 160;
  const values = snapshots.map((s) => Number(s.totalCurrentValue || 0));
  const maxV = values.length ? Math.max(...values) : 0;
  const minV = values.length ? Math.min(...values) : 0;
  const span = Math.max(1, maxV - minV);
  const points = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * chartWidth;
    const y = chartHeight - ((v - minV) / span) * chartHeight;
    return `${x},${y}`;
  });

  if (!token) {
    return (
      <div className="min-h-screen bg-gray-100 p-8 flex items-center justify-center">
        <div className="bg-white shadow-md rounded p-6 w-full max-w-md">
          <h1 className="text-2xl font-bold mb-4 text-center">🔐 FinTrackr</h1>
          <div className="flex gap-4 mb-4">
            <button onClick={() => setAuthMode("login")} className={`flex-1 px-3 py-2 rounded ${authMode === "login" ? "bg-blue-600 text-white" : "bg-gray-200"}`}>Login</button>
            <button onClick={() => setAuthMode("signup")} className={`flex-1 px-3 py-2 rounded ${authMode === "signup" ? "bg-blue-600 text-white" : "bg-gray-200"}`}>Sign Up</button>
          </div>
          <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
            <input type="email" placeholder="Email" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} className="border p-2 rounded" required />
            <input type="password" placeholder="Password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} className="border p-2 rounded" required />
            {authError && <div className="text-red-600 text-sm">{authError}</div>}
            <button className="bg-blue-600 text-white px-4 py-2 rounded">{authMode === "signup" ? "Create account" : "Login"}</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">📊 FinTrackr</h1>
        <button onClick={handleLogout} className="text-sm bg-gray-200 px-3 py-1 rounded">Logout</button>
      </div>

      {alertNotice && (
        <div className="mb-4 p-3 rounded bg-yellow-100 text-yellow-900">{alertNotice}</div>
      )}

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

      {/* Dashboard Visualizations */}
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        {/* Allocation pseudo-pie as stacked bars */}
        <div className="bg-white shadow-md rounded p-4">
          <h2 className="text-lg font-semibold mb-3">Portfolio Allocation</h2>
          <div className="flex h-6 w-full rounded overflow-hidden border">
            {allocation.map((a) => (
              <div key={a.symbol} title={`${a.symbol}: ${a.percent.toFixed(1)}%`} style={{ width: `${a.percent}%` }} className="h-full bg-blue-400" />
            ))}
          </div>
          <div className="mt-3 space-y-1">
            {allocation.map((a) => (
              <div key={a.symbol} className="flex justify-between text-sm">
                <span className="font-medium">{a.symbol}</span>
                <span>{a.percent.toFixed(2)}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* Historical value chart */}
        <div className="bg-white shadow-md rounded p-4">
          <h2 className="text-lg font-semibold mb-3">Portfolio History</h2>
          <div className="text-xs text-gray-600 mb-2">Last {snapshots.length} days</div>
          <svg width="100%" viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="bg-gray-50 border rounded">
            {points.length > 1 ? (
              <polyline fill="none" stroke="#2563eb" strokeWidth="2" points={points.join(" ")} />
            ) : (
              <text x="8" y="20" fontSize="12" fill="#666">No data yet</text>
            )}
          </svg>
        </div>
      </div>

      {/* Stock Lookup with extras */}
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
          <button onClick={() => setDrawerOpen(true)} className="px-3 py-2 bg-gray-200 rounded" disabled={!profile}>Details</button>
        </div>
        {/* Mini quote card */}
        {shortQuote && (
          <div className="mt-4 p-3 border rounded flex gap-6 text-sm">
            <div><span className="font-semibold">Symbol:</span> {shortQuote.symbol}</div>
            <div><span className="font-semibold">Price:</span> {formatCurrency(shortQuote.price)}</div>
            <div><span className="font-semibold">Volume:</span> {formatNumber(shortQuote.volume)}</div>
            <div><span className="font-semibold">Updated:</span> {shortQuote.lastUpdated}</div>
          </div>
        )}
        {quote && (
          <div className="mt-3 text-sm">
            <div className="flex gap-6">
              <div>
                <span className="font-semibold">Symbol:</span> {quote.symbol}
              </div>
              <div>
                <span className="font-semibold">Price:</span> {formatCurrency(quote.price)}
              </div>
              <div className={quote.change >= 0 ? "text-green-600" : "text-red-600"}>
                <span className="font-semibold">Change:</span> {formatCurrency(quote.change)} ({quote.changePercent})
              </div>
              <div>
                <span className="font-semibold">Updated:</span> {quote.lastUpdated}
              </div>
            </div>
          </div>
        )}
        {(quoteError || infoError) && <div className="mt-3 text-red-600 text-sm">{quoteError || infoError}</div>}

        {/* News panel */}
        {news && news.length > 0 && (
          <div className="mt-6">
            <h3 className="font-semibold mb-2">News</h3>
            <div className="space-y-2">
              {news.map((n) => (
                <div key={n.url} className="p-2 border rounded text-sm">
                  <a href={n.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{n.title}</a>
                  <div className="text-gray-600">{new Date(n.publishedDate || n.date || Date.now()).toLocaleString()}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Watchlist */}
      <div className="bg-white shadow-md rounded p-4 mb-6">
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-lg font-semibold">Watchlist</h2>
          <div className="flex gap-2">
            <input value={watchSymbol} onChange={(e) => setWatchSymbol(e.target.value.toUpperCase())} placeholder="Symbol" className="border p-2 rounded" />
            <button onClick={addWatch} className="bg-blue-600 text-white px-3 py-2 rounded">Add</button>
          </div>
        </div>
        {watchError && <div className="mb-2 text-sm text-red-600">{watchError}</div>}
        <div className="overflow-x-auto">
          <table className="table-auto w-full">
            <thead>
              <tr className="bg-gray-100">
                <th className="px-3 py-2 text-left">Symbol</th>
                <th className="px-3 py-2 text-left">Price</th>
                <th className="px-3 py-2 text-left">Volume</th>
                <th className="px-3 py-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {watchlist.map((w) => (
                <tr key={w._id} className="border-t">
                  <td className="px-3 py-2 font-medium">{w.symbol}</td>
                  <td className="px-3 py-2">{w.price != null ? formatCurrency(w.price) : "--"}</td>
                  <td className="px-3 py-2">{w.volume != null ? formatNumber(w.volume) : "--"}</td>
                  <td className="px-3 py-2">
                    <button onClick={() => removeWatch(w._id)} className="bg-red-600 text-white px-3 py-1 rounded">Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Details Drawer */}
      {drawerOpen && profile && (
        <div className="fixed inset-0 bg-black/40 flex" onClick={() => setDrawerOpen(false)}>
          <div className="ml-auto w-full max-w-md bg-white h-full p-5 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-semibold">{profile.companyName || profile.company || profile.symbol}</h3>
              <button onClick={() => setDrawerOpen(false)} className="px-2 py-1 rounded bg-gray-200">Close</button>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-gray-600">Symbol</span><span className="font-medium">{profile.symbol}</span></div>
              <div className="flex justify-between"><span className="text-gray-600">Sector</span><span className="font-medium">{profile.sector || "-"}</span></div>
              <div className="flex justify-between"><span className="text-gray-600">Industry</span><span className="font-medium">{profile.industry || "-"}</span></div>
              <div className="flex justify-between"><span className="text-gray-600">Market Cap</span><span className="font-medium">{formatCurrency(profile.mktCap || profile.marketCap || 0)}</span></div>
              <div className="flex justify-between"><span className="text-gray-600">Exchange</span><span className="font-medium">{profile.exchange || "-"}</span></div>
              <div className="flex justify-between"><span className="text-gray-600">Country</span><span className="font-medium">{profile.country || "-"}</span></div>
              <div className="flex justify-between"><span className="text-gray-600">Currency</span><span className="font-medium">{profile.currency || "-"}</span></div>
              {profile.website && (
                <div className="flex justify-between"><span className="text-gray-600">Website</span><a className="font-medium text-blue-600 hover:underline" href={profile.website} target="_blank" rel="noreferrer">{profile.website}</a></div>
              )}
              {profile.description && (
                <div>
                  <div className="text-gray-600 mb-1">About</div>
                  <p className="text-sm leading-5 whitespace-pre-wrap">{profile.description}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Alerts UI */}
      <div className="bg-white shadow-md rounded p-4 mt-6">
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-lg font-semibold">Alerts</h2>
          <form className="flex gap-2 items-center" onSubmit={async (e) => { e.preventDefault(); try { await createAlert({ symbol: alertSymbol.trim().toUpperCase(), direction: alertDirection, price: Number(alertPrice) }); setAlertSymbol(""); setAlertPrice(""); loadAlerts(); } catch (err) { alert(err?.response?.data?.error || "Failed to create alert"); } }}>
            <input value={alertSymbol} onChange={(e) => setAlertSymbol(e.target.value)} placeholder="Symbol" className="border p-2 rounded" required />
            <select value={alertDirection} onChange={(e) => setAlertDirection(e.target.value)} className="border p-2 rounded">
              <option value="above">Above</option>
              <option value="below">Below</option>
            </select>
            <input type="number" step="0.01" value={alertPrice} onChange={(e) => setAlertPrice(e.target.value)} placeholder="Price" className="border p-2 rounded" required />
            <button className="bg-blue-600 text-white px-3 py-2 rounded">Add</button>
          </form>
        </div>
        <div className="overflow-x-auto">
          <table className="table-auto w-full">
            <thead>
              <tr className="bg-gray-100">
                <th className="px-3 py-2 text-left">Symbol</th>
                <th className="px-3 py-2 text-left">Rule</th>
                <th className="px-3 py-2 text-left">Active</th>
                <th className="px-3 py-2 text-left">Last Triggered</th>
                <th className="px-3 py-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {alerts.map((a) => (
                <tr key={a._id} className="border-t">
                  <td className="px-3 py-2 font-medium">{a.symbol}</td>
                  <td className="px-3 py-2">{a.direction} {formatCurrency(a.price)}</td>
                  <td className="px-3 py-2">{a.active ? "Yes" : "No"}</td>
                  <td className="px-3 py-2">{a.lastTriggeredAt ? new Date(a.lastTriggeredAt).toLocaleString() : "-"}</td>
                  <td className="px-3 py-2">
                    <button onClick={async () => { await deleteAlert(a._id); loadAlerts(); }} className="bg-red-600 text-white px-3 py-1 rounded">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
              <th className="px-4 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {portfolio.map((item) => (
              <tr key={item._id} className="text-center border-t">
                <td className="px-4 py-2 font-semibold">{item.symbol}</td>
                <td className="px-4 py-2">{item.shares}</td>
                <td className="px-4 py-2">{formatCurrency(item.purchasePrice)}</td>
                <td className="px-4 py-2">
                  {item.currentPrice != null ? formatCurrency(item.currentPrice) : "--"}
                </td>
                <td
                  className={`px-4 py-2 font-bold ${
                    item.dailyChange >= 0 ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {item.dailyChange ? `${formatCurrency(item.dailyChange)} (${item.dailyChangePercent})` : "--"}
                </td>
                <td className="px-4 py-2">{formatCurrency(item.invested)}</td>
                <td className="px-4 py-2">{formatCurrency(item.currentValue)}</td>
                <td
                  className={`px-4 py-2 font-bold ${
                    item.gainLoss >= 0 ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {item.gainLoss !== null ? formatCurrency(item.gainLoss) : formatCurrency(0)}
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
                <td className="px-4 py-2">
                  <button
                    onClick={() => handleDelete(item._id)}
                    className="text-white bg-red-600 hover:bg-red-700 px-3 py-1 rounded"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Portfolio Summary */}
      <div className="bg-white shadow-md rounded p-4 mt-6">
        <h2 className="text-xl font-bold mb-2">Summary</h2>
        <p>💰 Total Investment: {formatCurrency(summary.totalInvestment || 0)}</p>
        <p>📈 Current Value: {formatCurrency(summary.totalCurrentValue || 0)}</p>
        <p
          className={`font-bold ${
            (summary.overallGainLoss || 0) >= 0 ? "text-green-600" : "text-red-600"
          }`}
        >
          📊 Overall Gain/Loss: {formatCurrency(summary.overallGainLoss || 0)} (
          {summary.overallGainLossPercent || "0.00"}%)
        </p>
      </div>
    </div>
  );
}

export default App;
