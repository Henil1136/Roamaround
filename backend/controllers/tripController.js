const crypto = require("crypto");
const Trip = require("../models/Trip");

const makeShareSlug = () => crypto.randomBytes(8).toString("base64url");

exports.searchPlaces = async (req, res, next) => {
  try {
    const query = String(req.query.q || "").trim();
    if (query.length < 3 || query.length > 200) {
      return res.status(400).json({ message: "Search must be between 3 and 200 characters." });
    }
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (!apiKey) return res.status(503).json({ message: "Place search is not configured yet. Add GOOGLE_MAPS_API_KEY to the backend environment." });

    const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress",
      },
      body: JSON.stringify({ textQuery: query, maxResultCount: 8 }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const providerError = await response.json().catch(() => ({}));
      const status = response.status === 429 ? 429 : 502;
      return res.status(status).json({ message: providerError.error?.message || "Place search is temporarily unavailable." });
    }
    const data = await response.json();
    res.json((data.places || []).map((place) => ({
      id: place.id,
      name: place.displayName?.text || "Unnamed place",
      address: place.formattedAddress || "",
    })));
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return res.status(504).json({ message: "Place search took too long. Try again." });
    }
    next(error);
  }
};

exports.getTrips = async (req, res, next) => {
  try {
    const trips = await Trip.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json(trips);
  } catch (error) { next(error); }
};

exports.createTrip = async (req, res, next) => {
  try {
    const { name, description, startDate, endDate, budget } = req.body;
    if (!name?.trim()) return res.status(400).json({ message: "Trip name is required" });
    if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
      return res.status(400).json({ message: "End date must be on or after the start date" });
    }
    const trip = await Trip.create({ user: req.user._id, name, description, startDate, endDate, budget });
    res.status(201).json(trip);
  } catch (error) { next(error); }
};

exports.updateTrip = async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: "Trip not found" });
    const allowed = ["name", "description", "startDate", "endDate", "budget", "stops"];
    for (const field of allowed) if (req.body[field] !== undefined) trip[field] = req.body[field];
    if (trip.startDate && trip.endDate && trip.endDate < trip.startDate) {
      return res.status(400).json({ message: "End date must be on or after the start date" });
    }
    await trip.save();
    res.json(trip);
  } catch (error) { next(error); }
};

exports.deleteTrip = async (req, res, next) => {
  try {
    const trip = await Trip.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: "Trip not found" });
    res.json({ message: "Trip deleted" });
  } catch (error) { next(error); }
};

exports.addNote = async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: "Trip not found" });
    const text = String(req.body.text || "").trim();
    if (!text) return res.status(400).json({ message: "Note text is required" });
    if (text.length > 3000) return res.status(400).json({ message: "Notes cannot exceed 3000 characters" });
    trip.notes.push({ text });
    await trip.save();
    res.status(201).json(trip.notes);
  } catch (error) { next(error); }
};

exports.deleteNote = async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: "Trip not found" });
    trip.notes.pull({ _id: req.params.noteId });
    await trip.save();
    res.json(trip.notes);
  } catch (error) { next(error); }
};

exports.addChecklistItem = async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: "Trip not found" });
    const item = String(req.body.item || "").trim();
    if (!item) return res.status(400).json({ message: "Checklist item is required" });
    if (item.length > 200) return res.status(400).json({ message: "Checklist items cannot exceed 200 characters" });
    trip.checklist.push({ item, cat: req.body.cat || "misc" });
    await trip.save();
    res.status(201).json(trip.checklist);
  } catch (error) { next(error); }
};

exports.updateChecklistItem = async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: "Trip not found" });
    const item = trip.checklist.id(req.params.itemId);
    if (!item) return res.status(404).json({ message: "Checklist item not found" });
    if (typeof req.body.packed === "boolean") item.packed = req.body.packed;
    await trip.save();
    res.json(trip.checklist);
  } catch (error) { next(error); }
};

exports.deleteChecklistItem = async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: "Trip not found" });
    trip.checklist.pull({ _id: req.params.itemId });
    await trip.save();
    res.json(trip.checklist);
  } catch (error) { next(error); }
};

exports.shareTrip = async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: "Trip not found" });
    if (!trip.shareSlug) trip.shareSlug = makeShareSlug();
    trip.isPublic = true;
    await trip.save();
    res.json({ shareSlug: trip.shareSlug });
  } catch (error) { next(error); }
};

exports.unshareTrip = async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: "Trip not found" });
    trip.isPublic = false;
    await trip.save();
    res.json({ message: "Trip is private" });
  } catch (error) { next(error); }
};

exports.getSharedTrip = async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ shareSlug: req.params.slug, isPublic: true })
      .select("name startDate endDate stops user")
      .populate("user", "name");
    if (!trip) return res.status(404).json({ message: "Shared trip not found" });
    res.json(trip);
  } catch (error) { next(error); }
};
