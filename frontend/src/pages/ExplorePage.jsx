import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { exploreAPI } from "../services/api";

const interestsList = [
  ["food", "Food"], ["cafes", "Cafés"], ["culture", "Culture"], ["nature", "Nature"],
  ["nightlife", "Nightlife"], ["shopping", "Shopping"], ["history", "History"],
  ["arts", "Arts"], ["family", "Family friendly"], ["wellness", "Wellness"], ["local-life", "Local life"],
];
const categories = [["all", "All"], ["hotel", "Stays"], ["restaurant", "Restaurants"], ["cafe", "Cafés"], ["things to do", "Things to do"], ["neighborhood", "Neighborhoods"]];
const priceNames = { PRICE_LEVEL_FREE: "Free", PRICE_LEVEL_INEXPENSIVE: "$", PRICE_LEVEL_MODERATE: "$$", PRICE_LEVEL_EXPENSIVE: "$$$", PRICE_LEVEL_VERY_EXPENSIVE: "$$$$" };
const inputClass = "w-full border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-stone-900";
const buttonClass = "border border-stone-900 bg-stone-900 px-4 py-2.5 text-sm text-white hover:bg-stone-700 disabled:opacity-50";
const distanceKm = (a, b) => {
  if (!a || !b || !Number.isFinite(a.latitude) || !Number.isFinite(a.longitude)) return Infinity;
  const rad = (value) => value * Math.PI / 180;
  const dLat = rad(a.latitude - b.latitude);
  const dLng = rad(a.longitude - b.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(b.latitude)) * Math.cos(rad(a.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

export default function ExplorePage() {
  const { user, updateProfile } = useAuth();
  const [category, setCategory] = useState("all");
  const [view, setView] = useState("discover");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [sort, setSort] = useState("recommended");
  const [location, setLocation] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savingInterest, setSavingInterest] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reviewPlace, setReviewPlace] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewText, setReviewText] = useState("");
  const [rating, setRating] = useState(5);
  const [reviewSaving, setReviewSaving] = useState(false);

  const runSearch = async (event) => {
    event?.preventDefault();
    if (query.trim().length < 2) { setError("Enter a place or destination to explore."); return; }
    setView("discover"); setLoading(true); setError(""); setNotice(""); setReviewPlace(null);
    try {
      const found = await exploreAPI.search(query.trim(), category, location);
      setResults(Array.isArray(found) ? found : []);
      setSubmittedQuery(query.trim());
      if (!found?.length) setNotice("No places matched. Try a nearby city or a more specific search.");
    } catch (err) { setResults([]); setError(err.message || "Could not search places."); }
    finally { setLoading(false); }
  };

  const showSavedPlaces = async () => {
    setView("saved"); setLoading(true); setError(""); setNotice(""); setReviewPlace(null);
    try {
      const saved = await exploreAPI.saved();
      setResults(Array.isArray(saved) ? saved : []);
      setSubmittedQuery("Saved places");
      if (!saved?.length) setNotice("You have not saved any places yet. Search places and select Save to collect them here.");
    } catch (err) { setResults([]); setError(err.message || "Could not load saved places."); }
    finally { setLoading(false); }
  };

  const getLocation = () => {
    setError("");
    if (!navigator.geolocation) return setError("Location sharing is not available in this browser.");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setLocation({ latitude: coords.latitude, longitude: coords.longitude }); setNotice("Nearby sorting is on. Your coordinates are used for this search and are not saved."); },
      () => setError("Location permission was not granted. You can still search by city."),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  };

  const sortedResults = useMemo(() => [...results].map((place) => ({ ...place, distance: distanceKm(place, location) })).sort((a, b) => {
    if (sort === "distance") return a.distance - b.distance;
    if (sort === "likes") return b.likeCount - a.likeCount || b.communityRating - a.communityRating;
    if (sort === "rating") return (b.googleRating || 0) - (a.googleRating || 0) || (b.googleReviewCount || 0) - (a.googleReviewCount || 0);
    if (sort === "price-low" || sort === "price-high") {
      const rank = (value) => ({ PRICE_LEVEL_FREE: 0, PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 })[value] ?? 5;
      return (sort === "price-low" ? rank(a.priceLevel) - rank(b.priceLevel) : rank(b.priceLevel) - rank(a.priceLevel));
    }
    const interestScore = (place) => {
      const text = `${place.type} ${place.name} ${place.address}`.toLowerCase();
      const terms = {
        food: ["restaurant", "food", "bakery", "market"], cafes: ["cafe", "coffee", "tea"],
        culture: ["museum", "gallery", "cultural", "theater", "theatre"], nature: ["park", "garden", "nature", "beach", "trail"],
        nightlife: ["bar", "nightclub", "nightlife", "music"], shopping: ["shop", "store", "market", "mall"],
        history: ["historic", "history", "monument", "museum"], arts: ["art", "gallery", "theater", "theatre"],
        family: ["family", "children", "zoo", "aquarium", "park"], wellness: ["spa", "wellness", "yoga", "fitness"],
        "local-life": ["market", "neighborhood", "local", "community"],
      };
      const interestPoints = (user?.interests || []).reduce((score, interest) => score + Number((terms[interest] || [interest]).some((term) => text.includes(term))), 0);
      const budgetRank = { Budget: 1, "Mid-range": 2, Luxury: 4 }[user?.budgetLevel] ?? 2;
      const rank = (value) => ({ PRICE_LEVEL_FREE: 0, PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 })[value];
      const placeRank = rank(place.priceLevel);
      const budgetPoints = placeRank === undefined ? 0 : Math.max(0, 1 - Math.abs(placeRank - budgetRank) / 4);
      return interestPoints * 2 + budgetPoints;
    };
    return interestScore(b) - interestScore(a) || b.likeCount - a.likeCount || (b.googleRating || 0) - (a.googleRating || 0);
  }), [results, sort, location, user?.interests]);

  const toggleInterest = async (interest) => {
    const current = user?.interests || [];
    const interests = current.includes(interest) ? current.filter((item) => item !== interest) : [...current, interest];
    setSavingInterest(true); setError("");
    try { await updateProfile({ interests }); setNotice("Your recommendations have been updated."); }
    catch (err) { setError(err.message || "Could not save your interests."); }
    finally { setSavingInterest(false); }
  };
  const setBudgetPreference = async (budgetLevel) => {
    setSavingInterest(true); setError("");
    try { await updateProfile({ budgetLevel }); setNotice("Your budget preference has been updated."); }
    catch (err) { setError(err.message || "Could not save your budget preference."); }
    finally { setSavingInterest(false); }
  };

  const togglePlaceLike = async (place) => {
    try {
      const result = await exploreAPI.likePlace(place.id);
      setResults((current) => current.map((item) => item.id === place.id ? { ...item, liked: result.liked, likeCount: result.likeCount } : item));
    } catch (err) { setError(err.message); }
  };
  const togglePlaceSave = async (place) => {
    try {
      const result = await exploreAPI.savePlace(place.id);
      setResults((current) => result.saved ? current.map((item) => item.id === place.id ? { ...item, saved: true } : item) : view === "saved" ? current.filter((item) => item.id !== place.id) : current.map((item) => item.id === place.id ? { ...item, saved: false } : item));
      setNotice(result.saved ? "Saved to your places." : "Removed from saved places.");
    } catch (err) { setError(err.message); }
  };
  const openReviews = async (place) => {
    setReviewPlace(place); setReviewsLoading(true); setError("");
    try { setReviews(await exploreAPI.reviews(place.id)); }
    catch (err) { setError(err.message || "Could not load RoamAround reviews."); }
    finally { setReviewsLoading(false); }
  };
  const submitReview = async (event) => {
    event.preventDefault();
    if (!reviewPlace) return;
    setReviewSaving(true); setError("");
    try {
      const review = await exploreAPI.createReview(reviewPlace.id, { rating: Number(rating), text: reviewText.trim() });
      setReviews((current) => [review, ...current.filter((item) => !item.mine)]);
      setReviewText("");
      setResults((current) => current.map((item) => item.id === reviewPlace.id ? { ...item, communityReviewCount: review.communityReviewCount, communityRating: review.communityRating } : item));
    } catch (err) { setError(err.message || "Could not submit your review."); }
    finally { setReviewSaving(false); }
  };
  const toggleReviewLike = async (review) => {
    try {
      const result = await exploreAPI.likeReview(review._id);
      setReviews((current) => current.map((item) => item._id === review._id ? { ...item, liked: result.liked, likeCount: result.likeCount } : item));
    } catch (err) { setError(err.message); }
  };

  if (!user) return <section className="mx-auto max-w-3xl px-6 py-32 text-center"><p className="mb-3 text-xs uppercase tracking-[.18em] text-stone-500">RoamAround Explore</p><h1 className="font-serif text-4xl">Explore with your community</h1><p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-stone-600">Sign in to search real places, save favorites, and share recommendations with other travelers.</p><Link to="/login" className={`${buttonClass} mt-7 inline-block`}>Sign in to explore</Link></section>;

  return <section className="page-frame mx-auto max-w-6xl px-5 pb-20 pt-28 sm:px-8">
    <header className="travel-page-header line-panel mb-8 border"><p className="page-kicker mb-2 text-xs uppercase tracking-[.18em] text-stone-500">RoamAround / Explore</p><h1 className="font-serif text-4xl tracking-tight">Find places worth your time.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-stone-600">Explore live listings, see RoamAround community feedback, save places, and build a taste profile for better recommendations.</p></header>
    {error && <p role="alert" className="mb-4 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}{notice && <p role="status" className="mb-4 border border-stone-200 bg-stone-50 px-4 py-3 text-sm text-stone-700">{notice}</p>}
    <div className="mb-5 flex gap-1 border-b border-stone-200"><button type="button" onClick={() => { setView("discover"); setSubmittedQuery(""); setResults([]); setNotice(""); }} className={`border-b-2 px-4 py-3 text-sm ${view === "discover" ? "border-stone-900 text-stone-950" : "border-transparent text-stone-500"}`}>Discover</button><button type="button" onClick={showSavedPlaces} className={`border-b-2 px-4 py-3 text-sm ${view === "saved" ? "border-stone-900 text-stone-950" : "border-transparent text-stone-500"}`}>Saved places</button></div>
    <section className="line-panel mb-7 border p-4 shadow-[0_8px_28px_rgba(55,69,52,0.045)] sm:p-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="page-kicker text-xs uppercase tracking-[.16em] text-stone-500">Your taste profile</p><h2 className="mt-1 font-serif text-xl">What do you enjoy when you travel?</h2></div><span className="text-xs text-stone-500">{savingInterest ? "Saving…" : `${user.interests?.length || 0} selected`}</span></div><div className="mt-4 flex flex-wrap gap-2">{interestsList.map(([id, label]) => <button key={id} type="button" disabled={savingInterest} aria-pressed={user.interests?.includes(id) || false} onClick={() => toggleInterest(id)} className={`border px-3 py-2 text-xs ${user.interests?.includes(id) ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 text-stone-700 hover:border-stone-900"}`}>{label}</button>)}</div><div className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-200 pt-4"><label htmlFor="budget-preference" className="text-xs text-stone-600">Typical budget level</label><select id="budget-preference" disabled={savingInterest} value={user.budgetLevel || "Mid-range"} onChange={(event) => setBudgetPreference(event.target.value)} className="border border-stone-300 bg-white px-3 py-2 text-xs"><option>Budget</option><option>Mid-range</option><option>Luxury</option></select></div><p className="mt-3 text-xs text-stone-500">These choices shape your “Recommended for you” sorting. Change them anytime.</p></section>
    {view === "discover" && <form onSubmit={runSearch} className="line-panel border p-4 shadow-[0_8px_28px_rgba(55,69,52,0.05)] sm:p-5"><div className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">{categories.map(([id, label]) => <button key={id} type="button" onClick={() => setCategory(id)} className={`border-b-2 px-3 py-2 text-sm ${category === id ? "border-stone-900 text-stone-950" : "border-transparent text-stone-500 hover:text-stone-900"}`}>{label}</button>)}</div><div className="mt-4 flex flex-col gap-2 sm:flex-row"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a city, neighborhood, cuisine, or place" aria-label="Search places" className={inputClass}/><button type="button" onClick={getLocation} className="border border-stone-300 px-3 py-2 text-sm hover:border-stone-900">{location ? "Nearby on" : "Use my location"}</button><button disabled={loading} className={`${buttonClass} shrink-0`}>{loading ? "Searching…" : "Search"}</button></div><p className="mt-2 text-[11px] text-stone-500">Nearby uses this search only; your location is not saved. Google price levels are broad estimates, not current hotel or restaurant quotes.</p></form>}
    {submittedQuery && <div className="mt-6 flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-serif text-2xl">{view === "saved" ? "Saved places" : `${categories.find(([id]) => id === category)?.[1]} in ${submittedQuery}`}</h2><p className="mt-1 text-xs text-stone-500">{sortedResults.length} places{view === "saved" ? " · Details refreshed from Google Maps · Up to 20 places" : " · Powered by Google Maps"}</p></div><label className="text-xs text-stone-500">Sort by<select className="ml-2 border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900" value={sort} onChange={(event) => setSort(event.target.value)}><option value="recommended">Recommended for you</option><option value="likes">RoamAround likes</option><option value="rating">Google rating</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="distance" disabled={!location}>Distance: nearest first{!location ? " (share location)" : ""}</option></select></label></div>}
    {submittedQuery && !loading && sortedResults.length === 0 && !error && <p className="mt-5 border border-dashed border-stone-300 p-8 text-center text-sm text-stone-600">No results for this search. Try changing the category or location.</p>}
    {sortedResults.length > 0 && <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]"><div className="grid content-start gap-3 md:grid-cols-2">{sortedResults.map((place) => <article key={place.id} className="line-card travel-place-card border p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-serif text-xl">{place.name}</h3><p className="mt-1 text-xs leading-5 text-stone-500">{place.address}</p></div><button type="button" aria-pressed={place.saved} aria-label={place.saved ? `Unsave ${place.name}` : `Save ${place.name}`} onClick={() => togglePlaceSave(place)} className={`border px-3 py-2 text-xs ${place.saved ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 hover:border-stone-900"}`}>{place.saved ? "Saved" : "Save"}</button></div><div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600"><span>Google {place.googleRating ? `★ ${place.googleRating} (${place.googleReviewCount || 0})` : "rating unavailable"}</span><span>RoamAround {place.communityRating ? `★ ${place.communityRating}` : "not rated yet"}</span><span>{priceNames[place.priceLevel] || "Price unavailable"}</span>{Number.isFinite(place.distance) && <span>{place.distance < 1 ? `${Math.round(place.distance * 1000)} m away` : `${place.distance.toFixed(1)} km away`}</span>}</div><p className="mt-2 text-[11px] text-stone-400">Google rating and price level are separate from RoamAround reviews.</p><div className="mt-4 flex flex-wrap items-center gap-2"><button type="button" onClick={() => togglePlaceLike(place)} className="border border-stone-300 px-3 py-2 text-xs hover:border-stone-900">{place.liked ? "♥ Liked" : "♡ Like"} · {place.likeCount}</button><button type="button" onClick={() => openReviews(place)} className="border border-stone-300 px-3 py-2 text-xs hover:border-stone-900">Community reviews · {place.communityReviewCount}</button><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name)}&query_place_id=${encodeURIComponent(place.id)}`} target="_blank" rel="noreferrer" className="ml-auto text-xs underline underline-offset-2">Open in Maps ↗</a></div></article>)}</div>
      <aside className="line-panel border p-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">{reviewPlace ? <><div className="flex items-start justify-between gap-3"><div><p className="page-kicker text-xs uppercase tracking-wide text-stone-500">RoamAround community</p><h2 className="mt-1 font-serif text-xl">{reviewPlace.name}</h2></div><button onClick={() => setReviewPlace(null)} aria-label="Close reviews" className="border border-stone-300 px-2 py-1 text-sm">×</button></div><form onSubmit={submitReview} className="mt-4 border-b border-stone-200 pb-4"><label className="block text-xs text-stone-600">Your rating<select value={rating} onChange={(event) => setRating(event.target.value)} className="ml-2 border border-stone-300 bg-white px-2 py-1 text-sm">{[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} / 5</option>)}</select></label><textarea required minLength={10} maxLength={2000} value={reviewText} onChange={(event) => setReviewText(event.target.value)} placeholder="Share what you experienced. Keep it useful for other travelers." className={`${inputClass} mt-3 min-h-24 resize-y`}/><button disabled={reviewSaving} className={`${buttonClass} mt-2 w-full`}>{reviewSaving ? "Posting…" : "Post or update your review"}</button></form>{reviewsLoading ? <p className="py-5 text-sm text-stone-500">Loading reviews…</p> : reviews.length ? <ul className="divide-y divide-stone-200">{reviews.map((review) => <li key={review._id} className="py-4"><div className="flex justify-between gap-2"><div><p className="text-sm font-medium">{review.author} <span className="font-normal text-stone-500">· {review.rating}/5</span></p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-stone-700">{review.text}</p></div><button onClick={() => toggleReviewLike(review)} className="h-fit text-xs text-stone-500 hover:text-stone-900">{review.liked ? "♥" : "♡"} {review.likeCount}</button></div>{!review.mine && <button onClick={async () => { try { await exploreAPI.reportReview(review._id); setNotice("Review reported for moderation."); } catch (err) { setError(err.message); } }} className="mt-2 text-[10px] text-stone-400 underline">Report</button>}</li>)}</ul> : <p className="py-5 text-sm text-stone-500">No RoamAround reviews yet. Be the first traveler to share a useful note.</p>}</> : <div className="py-7"><p className="page-kicker text-xs uppercase tracking-wide text-stone-500">Community reviews</p><h2 className="mt-2 font-serif text-2xl">Traveler experience belongs here.</h2><p className="mt-3 text-sm leading-6 text-stone-600">Choose a place to read and write RoamAround reviews. Comments and likes here come from our members, separate from provider ratings.</p></div>}</aside></div>}
    {!submittedQuery && <div className="mt-8 grid gap-4 border border-dashed border-stone-300 p-6 sm:grid-cols-2"><div><h2 className="font-serif text-2xl">A community list, shaped around you.</h2><p className="mt-2 text-sm leading-6 text-stone-600">Choose a category and destination to discover real places. Sort by price level, distance, provider rating, community likes, or your interests.</p></div><div className="self-center text-xs leading-6 text-stone-500"><p>Recommended results use your chosen interests, community likes, and provider rating.</p><p>RoamAround will not display made-up listings or reviews.</p></div></div>}
  </section>;
}
