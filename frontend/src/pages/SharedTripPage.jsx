import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { sharedTripsAPI } from "../services/api";

export default function SharedTripPage() {
  const location = useLocation();
  const slug = location.pathname.split("/").filter(Boolean).at(-1);
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    sharedTripsAPI.get(slug)
      .then(setTrip)
      .catch((requestError) => setError(requestError.message || "This shared itinerary is unavailable."));
  }, [slug]);

  if (error) return <section className="mx-auto max-w-3xl px-6 py-32 text-center"><h1 className="font-serif text-3xl">This itinerary is unavailable</h1><p className="mt-3 text-sm text-stone-600">It may have been made private or the link may be incorrect.</p></section>;
  if (!trip) return <div className="px-6 py-32 text-center text-sm text-stone-500">Loading shared itinerary…</div>;

  return <section className="page-frame mx-auto max-w-4xl px-5 pb-20 pt-28 sm:px-8">
    <p className="text-xs uppercase tracking-[.18em] text-stone-500">Shared itinerary · {trip.user?.name || "RoamAround traveler"}</p>
    <h1 className="mt-3 font-serif text-4xl">{trip.name}</h1>
    <p className="mt-3 text-sm text-stone-600">{trip.startDate ? new Date(trip.startDate).toLocaleDateString() : "Dates not set"}{trip.endDate ? ` – ${new Date(trip.endDate).toLocaleDateString()}` : ""}</p>
    <p className="line-panel mt-5 border-y px-4 py-4 text-xs leading-5 text-stone-500">This link shows the itinerary and place details. Private notes and checklist items stay with the owner. Check source links for current details and availability.</p>
    <div className="mt-7 space-y-7">{trip.stops?.map((stop) => <section key={stop._id} className="line-panel border p-5">
      <h2 className="mb-2 font-serif text-2xl">{stop.cityName}</h2>
      <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`places to visit in ${stop.cityName}`)}`} target="_blank" rel="noreferrer" className="mb-3 inline-block text-xs underline underline-offset-2">Find more places in Maps ↗</a>
      <ol className="space-y-2">{[...(stop.activities || [])].sort((a, b) => `${a.scheduledDate || "9999-12-31"}T${a.startTime || "23:59"}`.localeCompare(`${b.scheduledDate || "9999-12-31"}T${b.startTime || "23:59"}`) || (a.order || 0) - (b.order || 0)).map((activity, index) => <li key={activity._id} className="line-card border p-4">
        <p className="text-sm font-medium">{activity.scheduledDate ? `${new Date(`${activity.scheduledDate}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}${activity.startTime ? ` · ${activity.startTime}` : ""} · ` : activity.day ? `Day ${activity.day} · ` : `${index + 1}. `}{activity.name}</p>
        <p className="mt-1 text-xs text-stone-500">{[activity.type, activity.duration ? `${activity.duration} min` : "", activity.cost ? `Estimated cost ${activity.cost}` : ""].filter(Boolean).join(" · ")}</p>
        {activity.url && <a href={activity.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs underline underline-offset-2">Open source link</a>}
      </li>)}</ol>
    </section>)}</div>
  </section>;
}
