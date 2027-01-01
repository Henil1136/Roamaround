const express = require("express");
const { protect } = require("../middleware/auth");
const controller = require("../controllers/placesController");

const router = express.Router();
router.use(protect);
router.get("/saved", controller.savedPlaces);
router.get("/search", controller.search);
router.post("/:placeId/like", controller.togglePlaceLike);
router.post("/:placeId/save", controller.togglePlaceSave);
router.get("/:placeId/reviews", controller.listReviews);
router.post("/:placeId/reviews", controller.createReview);
router.post("/reviews/:reviewId/like", controller.toggleReviewLike);
router.post("/reviews/:reviewId/report", controller.reportReview);

module.exports = router;
