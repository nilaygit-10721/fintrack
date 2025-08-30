import mongoose from "mongoose";

const PortfolioSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    symbol: { type: String, required: true },
    shares: { type: Number, default: 0 },
    purchasePrice: { type: Number },
    fundType: { type: String }, // for Mutual Funds (optional)
    nav: { type: Number }, // NAV for MFs
    currentPrice: { type: Number }, // fetched via API
  },
  { timestamps: true }
);

export default mongoose.model("Portfolio", PortfolioSchema);
