const mongoose = require("mongoose");

// ── Sub-schemas ─────────────────────────────────────────────────

const activitySchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    type: String,
    cost: { type: Number, default: 0 },
    duration: Number,
    day: { type: Number, min: 1 },
    scheduledDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    startTime: { type: String, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    order: { type: Number, default: 0 },
    providerPlaceId: { type: String, trim: true, maxlength: 300 },
    url: { type: String, trim: true, maxlength: 2048 },
  },
  { _id: true }
);

const stopSchema = new mongoose.Schema(
  {
    cityName: { type: String, required: true },
    days: { type: Number, default: 1 },
    activities: [activitySchema],
  },
  { _id: true }
);

const noteSchema = new mongoose.Schema(
  {
    noteId: Number,
    text: { type: String, required: true },
    stopId: Number,               // optional — tied to a specific stop
    ts: { type: Date, default: Date.now },
  },
  { _id: true }
);

const checklistItemSchema = new mongoose.Schema(
  {
    itemId: Number,
    item: { type: String, required: true },
    cat: {
      type: String,
      enum: ["documents", "clothing", "electronics", "toiletries", "misc"],
      default: "misc",
    },
    packed: { type: Boolean, default: false },
  },
  { _id: true }
);

// ── Main Trip schema ─────────────────────────────────────────────

const tripSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Trip name is required"],
      trim: true,
      maxlength: [120, "Trip name cannot exceed 120 characters"],
    },
    description: { type: String, default: "", maxlength: 1000 },
    startDate: { type: Date },
    endDate: { type: Date },
    budget: { type: Number, default: 0 },
    coverPhoto: { type: String, default: "" },

    stops: [stopSchema],
    notes: [noteSchema],
    checklist: [checklistItemSchema],

    // Sharing
    isPublic: { type: Boolean, default: false },
    shareSlug: { type: String, unique: true, sparse: true }, // unique public URL slug
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual: total days
tripSchema.virtual("totalDays").get(function () {
  if (!this.startDate || !this.endDate) return 0;
  return Math.max(
    1,
    Math.ceil((this.endDate - this.startDate) / 86400000)
  );
});

// Sum the costs entered for places in this trip.
tripSchema.virtual("totalActivityCost").get(function () {
  return this.stops.reduce((sum, stop) =>
    sum + stop.activities.reduce((subtotal, place) => subtotal + (place.cost || 0), 0), 0);
});

module.exports = mongoose.model("Trip", tripSchema);
