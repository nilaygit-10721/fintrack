import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import portfolioRoutes from "./routes/Portfolio.js";
import stockRoutes from "./routes/stockRoutes.js";
import authRoutes from "./routes/auth.js";
import marketRoutes from "./routes/market.js";
import watchlistRoutes from "./routes/watchlist.js";
import snapshotRoutes from "./routes/snapshots.js";
import alertRoutes from "./routes/alerts.js";
import User from "./models/User.js";

dotenv.config();
const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/portfolio", portfolioRoutes);
app.use("/api/stock", stockRoutes);
app.use("/api/market", marketRoutes);
app.use("/api/watchlist", watchlistRoutes);
app.use("/api/snapshots", snapshotRoutes);
app.use("/api/alerts", alertRoutes);

// Basic route
app.get("/", (req, res) => {
  res.send("FinTrackr Backend Running 🚀");
});

// Simple SSE broadcaster for price updates
const sseClients = new Set();

app.get("/api/stream/prices", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  sseClients.add(res);
  req.on("close", () => {
    sseClients.delete(res);
    res.end();
  });

  // Initial ping to keep connection alive
  res.write(`event: ping\n` + `data: connected\n\n`);
});

export function broadcastPriceUpdate(payload) {
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(data);
    } catch (_) {}
  }
}

const PORT = process.env.PORT || 5000;
mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    // Best-effort cleanup of stale unique index from older schema
    try {
      await User.collection.dropIndex("username_1");
    } catch (_) {}

    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => console.error(err));
