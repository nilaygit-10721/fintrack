import mongoose from "mongoose";

const AlertSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true, required: true },
    symbol: { type: String, required: true },
    direction: { type: String, enum: ["above", "below"], required: true },
    price: { type: Number, required: true },
    active: { type: Boolean, default: true },
    lastTriggeredAt: { type: Date },
  },
  { timestamps: true }
);

AlertSchema.index({ userId: 1, symbol: 1, direction: 1, price: 1 }, { unique: true });

export default mongoose.model("Alert", AlertSchema);
