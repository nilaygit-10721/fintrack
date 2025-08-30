import mongoose from "mongoose";

const SnapshotSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true, required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    totalInvestment: { type: Number, required: true, default: 0 },
    totalCurrentValue: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

SnapshotSchema.index({ userId: 1, date: 1 }, { unique: true });

export default mongoose.model("Snapshot", SnapshotSchema);
