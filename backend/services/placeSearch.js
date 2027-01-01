const searchGooglePlaces = async ({ query, category, latitude, longitude }) => {
  if (typeof query !== "string" || query.trim().length < 2 || query.trim().length > 200) throw new Error("Place search text is invalid.");
  const textQuery = category && category !== "all" ? `${category} ${query}`.trim() : query;
  const body = { textQuery, maxResultCount: 20 };
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    body.locationBias = { circle: { center: { latitude, longitude }, radius: 30000 } };
  }
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.priceLevel,places.primaryType",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const providerError = await response.json().catch(() => ({}));
    const error = new Error(providerError.error?.message || "Place search is temporarily unavailable.");
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }
  const data = await response.json();
  return (data.places || []).map((place) => ({
    id: place.id,
    name: place.displayName?.text || "Unnamed place",
    address: place.formattedAddress || "",
    latitude: place.location?.latitude,
    longitude: place.location?.longitude,
    googleRating: place.rating,
    googleReviewCount: place.userRatingCount,
    priceLevel: place.priceLevel,
    type: place.primaryType || "",
  }));
};

const getGooglePlaceDetails = async (placeId) => {
  const response = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: {
      "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY,
      "X-Goog-FieldMask": "id,displayName,formattedAddress,location,rating,userRatingCount,priceLevel,primaryType",
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return null;
  const place = await response.json();
  return {
    id: place.id,
    name: place.displayName?.text || "Unnamed place",
    address: place.formattedAddress || "",
    latitude: place.location?.latitude,
    longitude: place.location?.longitude,
    googleRating: place.rating,
    googleReviewCount: place.userRatingCount,
    priceLevel: place.priceLevel,
    type: place.primaryType || "",
  };
};

module.exports = { searchGooglePlaces, getGooglePlaceDetails };
