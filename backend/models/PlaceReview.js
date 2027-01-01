const mongoose = require("mongoose");

const placeReviewSchema = new mongoose.Schema({
  placeId: { type: String, required: true, trim: true, maxlength: 300, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  text: { type: String, trim: true, required: true, maxlength: 2000 },
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  reportsBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  isHidden: { type: Boolean, default: false },
}, { timestamps: true });

placeReviewSchema.index({ placeId: 1, user: 1 }, { unique: true });
placeReviewSchema.index({ placeId: 1, createdAt: -1 });

module.exports = mongoose.model("PlaceReview", placeReviewSchema);
