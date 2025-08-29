import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import portfolioRoutes from "./routes/Portfolio.js";
import stockRoutes from "./routes/stockRoutes.js";

dotenv.config();
const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/portfolio", portfolioRoutes);
app.use("/api/stock", stockRoutes);

// Basic route
app.get("/", (req, res) => {
  res.send("FinTrackr Backend Running 🚀");
});

const PORT = process.env.PORT || 5000;
mongoose
  .connect(process.env.MONGO_URI)
  .then(() =>
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`))
  )
  .catch((err) => console.error(err));
