const mongoose = require("mongoose");
const User = require("../models/User");
const PlaceReview = require("../models/PlaceReview");
const { searchGooglePlaces, getGooglePlaceDetails } = require("../services/placeSearch");

const validPlaceId = (value) => typeof value === "string" && value.length >= 5 && value.length <= 300 && /^[\w:.-]+$/.test(value);

exports.search = async (req, res, next) => {
  try {
    const query = String(req.query.q || "").trim();
    const category = String(req.query.category || "all");
    const allowedCategories = new Set(["all", "hotel", "restaurant", "cafe", "things to do", "neighborhood"]);
    if (query.length < 2 || query.length > 160) return res.status(400).json({ message: "Search must be between 2 and 160 characters." });
    if (!allowedCategories.has(category)) return res.status(400).json({ message: "Choose a valid category." });
    if (!process.env.GOOGLE_MAPS_API_KEY) return res.status(503).json({ message: "Place search is not configured. Add GOOGLE_MAPS_API_KEY to the backend environment." });
    const latitude = req.query.lat === undefined ? undefined : Number(req.query.lat);
    const longitude = req.query.lng === undefined ? undefined : Number(req.query.lng);
    if ((latitude !== undefined && !Number.isFinite(latitude)) || (longitude !== undefined && !Number.isFinite(longitude))) return res.status(400).json({ message: "Location coordinates are invalid." });
    const places = await searchGooglePlaces({ query, category, latitude, longitude });
    const ids = places.map((place) => place.id);
    const [likeGroups, reviewGroups, user] = await Promise.all([
      User.aggregate([{ $match: { likedPlaceIds: { $in: ids } } }, { $unwind: "$likedPlaceIds" }, { $match: { likedPlaceIds: { $in: ids } } }, { $group: { _id: "$likedPlaceIds", count: { $sum: 1 } } }]),
      PlaceReview.aggregate([{ $match: { placeId: { $in: ids }, isHidden: false } }, { $group: { _id: "$placeId", count: { $sum: 1 }, average: { $avg: "$rating" } } }]),
      User.findById(req.user._id).select("interests likedPlaceIds savedPlaceIds budgetLevel"),
    ]);
    const likes = new Map(likeGroups.map((item) => [item._id, item.count]));
    const reviews = new Map(reviewGroups.map((item) => [item._id, item]));
    const liked = new Set(user?.likedPlaceIds || []);
    const saved = new Set(user?.savedPlaceIds || []);
    res.json(places.map((place) => {
      const review = reviews.get(place.id);
      return { ...place, likeCount: likes.get(place.id) || 0, liked: liked.has(place.id), saved: saved.has(place.id), communityReviewCount: review?.count || 0, communityRating: review ? Math.round(review.average * 10) / 10 : null };
    }));
  } catch (error) { if (error.status) return res.status(error.status).json({ message: error.message }); next(error); }
};

exports.savedPlaces = async (req, res, next) => {
  try {
    if (!process.env.GOOGLE_MAPS_API_KEY) return res.status(503).json({ message: "Place search is not configured." });
    const user = await User.findById(req.user._id).select("savedPlaceIds likedPlaceIds");
    const ids = (user?.savedPlaceIds || []).slice(0, 20);
    const settled = await Promise.allSettled(ids.map((id) => getGooglePlaceDetails(id)));
    const places = settled.filter((item) => item.status === "fulfilled" && item.value).map((item) => item.value);
    const [likeGroups, reviewGroups] = await Promise.all([
      User.aggregate([{ $match: { likedPlaceIds: { $in: ids } } }, { $unwind: "$likedPlaceIds" }, { $match: { likedPlaceIds: { $in: ids } } }, { $group: { _id: "$likedPlaceIds", count: { $sum: 1 } } }]),
      PlaceReview.aggregate([{ $match: { placeId: { $in: ids }, isHidden: false } }, { $group: { _id: "$placeId", count: { $sum: 1 }, average: { $avg: "$rating" } } }]),
    ]);
    const likes = new Map(likeGroups.map((item) => [item._id, item.count]));
    const reviews = new Map(reviewGroups.map((item) => [item._id, item]));
    const liked = new Set(user?.likedPlaceIds || []);
    res.json(places.map((place) => {
      const review = reviews.get(place.id);
      return { ...place, saved: true, liked: liked.has(place.id), likeCount: likes.get(place.id) || 0, communityReviewCount: review?.count || 0, communityRating: review ? Math.round(review.average * 10) / 10 : null };
    }));
  } catch (error) { next(error); }
};

exports.togglePlaceSave = async (req, res, next) => {
  try {
    if (!validPlaceId(req.params.placeId)) return res.status(400).json({ message: "Place ID is invalid." });
    const user = await User.findById(req.user._id).select("savedPlaceIds");
    const alreadySaved = user.savedPlaceIds.includes(req.params.placeId);
    if (!alreadySaved && user.savedPlaceIds.length >= 20) return res.status(409).json({ message: "Saved places is full. Remove a saved place before adding another." });
    await User.updateOne({ _id: user._id }, alreadySaved
      ? { $pull: { savedPlaceIds: req.params.placeId } }
      : { $addToSet: { savedPlaceIds: req.params.placeId } });
    res.json({ saved: !alreadySaved });
  } catch (error) { next(error); }
};

exports.togglePlaceLike = async (req, res, next) => {
  try {
    if (!validPlaceId(req.params.placeId)) return res.status(400).json({ message: "Place ID is invalid." });
    const user = await User.findById(req.user._id).select("likedPlaceIds");
    const alreadyLiked = user.likedPlaceIds.includes(req.params.placeId);
    await User.updateOne({ _id: user._id }, alreadyLiked
      ? { $pull: { likedPlaceIds: req.params.placeId } }
      : { $addToSet: { likedPlaceIds: req.params.placeId } });
    const likeCount = await User.countDocuments({ likedPlaceIds: req.params.placeId });
    res.json({ liked: !alreadyLiked, likeCount });
  } catch (error) { next(error); }
};

exports.listReviews = async (req, res, next) => {
  try {
    if (!validPlaceId(req.params.placeId)) return res.status(400).json({ message: "Place ID is invalid." });
    const reviews = await PlaceReview.find({ placeId: req.params.placeId, isHidden: false }).sort({ createdAt: -1 }).limit(50).populate("user", "name");
    res.json(reviews.map((review) => ({
      _id: review._id,
      rating: review.rating,
      text: review.text,
      author: review.user?.name || "RoamAround traveler",
      createdAt: review.createdAt,
      likeCount: review.likes.length,
      liked: review.likes.some((id) => String(id) === String(req.user._id)),
      mine: String(review.user?._id) === String(req.user._id),
    })));
  } catch (error) { next(error); }
};

exports.createReview = async (req, res, next) => {
  try {
    if (!validPlaceId(req.params.placeId)) return res.status(400).json({ message: "Place ID is invalid." });
    const rating = Number(req.body.rating);
    const text = String(req.body.text || "").trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ message: "Choose a rating from 1 to 5." });
    if (text.length < 10 || text.length > 2000) return res.status(400).json({ message: "A review must be between 10 and 2000 characters." });
    const review = await PlaceReview.findOneAndUpdate(
      { placeId: req.params.placeId, user: req.user._id },
      { $set: { rating, text, isHidden: false } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).populate("user", "name");
    const [stats] = await PlaceReview.aggregate([{ $match: { placeId: req.params.placeId, isHidden: false } }, { $group: { _id: "$placeId", count: { $sum: 1 }, average: { $avg: "$rating" } } }]);
    res.status(201).json({ _id: review._id, rating: review.rating, text: review.text, author: review.user.name, createdAt: review.createdAt, likeCount: review.likes.length, liked: false, mine: true, communityReviewCount: stats?.count || 0, communityRating: stats ? Math.round(stats.average * 10) / 10 : null });
  } catch (error) { if (error.code === 11000) return res.status(409).json({ message: "You already reviewed this place." }); next(error); }
};

exports.toggleReviewLike = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.reviewId)) return res.status(400).json({ message: "Review ID is invalid." });
    const review = await PlaceReview.findById(req.params.reviewId);
    if (!review || review.isHidden) return res.status(404).json({ message: "Review not found." });
    const alreadyLiked = review.likes.some((id) => String(id) === String(req.user._id));
    await PlaceReview.updateOne({ _id: review._id }, alreadyLiked
      ? { $pull: { likes: req.user._id } }
      : { $addToSet: { likes: req.user._id } });
    res.json({ liked: !alreadyLiked, likeCount: review.likes.length + (alreadyLiked ? -1 : 1) });
  } catch (error) { next(error); }
};

exports.reportReview = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.reviewId)) return res.status(400).json({ message: "Review ID is invalid." });
    const review = await PlaceReview.findByIdAndUpdate(req.params.reviewId, {
      $addToSet: { reportsBy: req.user._id },
      $set: { updatedAt: new Date() },
    }, { new: true });
    if (!review) return res.status(404).json({ message: "Review not found." });
    if (review.reportsBy.length >= 3) { review.isHidden = true; await review.save(); }
    res.json({ message: "Thanks. The review was reported for moderation." });
  } catch (error) { next(error); }
};
