const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [80, "Name cannot exceed 80 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please enter a valid email"],
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
      select: false,
    },
    photo: { type: String, default: "" },
    phone: { type: String, default: "", trim: true },
    bio: { type: String, default: "", maxlength: 500 },
    language: { type: String, default: "en" },
    currency: { type: String, default: "USD" },
    travelStyle: { type: String, default: "Explorer" },
    budgetLevel: { type: String, default: "Mid-range" },
    interests: [{ type: String, enum: ["food", "cafes", "culture", "nature", "nightlife", "shopping", "history", "arts", "family", "wellness", "local-life"] }],
    likedPlaceIds: [{ type: String, trim: true, maxlength: 300 }],
    savedPlaceIds: [{ type: String, trim: true, maxlength: 300 }],
    savedDestinations: [
      {
        cityId: Number,
        name: String,
        country: String,
        emoji: String,
      },
    ],
    preferences: {
      emailNotifications: { type: Boolean, default: true },
      marketingEmails: { type: Boolean, default: false },
      darkMode: { type: Boolean, default: false },
    },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    isActive: { type: Boolean, default: true },
    loginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

// Index for performance
userSchema.index({ role: 1 });

// Hash password before saving
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Instance method: compare passwords
userSchema.methods.comparePassword = async function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

// Never expose sensitive fields in JSON
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.loginAttempts;
  delete obj.lockUntil;
  return obj;
};

module.exports = mongoose.model("User", userSchema);
