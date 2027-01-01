const express = require("express");
const { protect } = require("../middleware/auth");
const trips = require("../controllers/tripController");

const router = express.Router();
router.use(protect);

router.route("/").get(trips.getTrips).post(trips.createTrip);
router.get("/places/search", trips.searchPlaces);
router.route("/:id").put(trips.updateTrip).delete(trips.deleteTrip);
router.post("/:id/notes", trips.addNote);
router.delete("/:id/notes/:noteId", trips.deleteNote);
router.post("/:id/checklist", trips.addChecklistItem);
router.route("/:id/checklist/:itemId").put(trips.updateChecklistItem).delete(trips.deleteChecklistItem);
router.post("/:id/share", trips.shareTrip);
router.post("/:id/unshare", trips.unshareTrip);

module.exports = router;
