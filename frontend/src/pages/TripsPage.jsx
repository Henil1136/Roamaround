import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { tripsAPI } from "../services/api";
import { toast } from "../components/common/Toast";

const inputClass = "w-full border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-stone-900";
const buttonClass = "border border-stone-900 bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50";
const quietButton = "border border-stone-300 px-3 py-2 text-sm text-stone-700 hover:border-stone-900 hover:text-stone-950";
const dateLabel = (date) => date ? new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Dates not set";

export default function TripsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [trips, setTrips] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [newTrip, setNewTrip] = useState({ name: "", startDate: "", endDate: "", budget: "" });
  const [place, setPlace] = useState({ cityName: "", name: "", type: "", day: "", cost: "", duration: "", url: "" });
  const [note, setNote] = useState("");
  const [checkItem, setCheckItem] = useState("");
  const [tab, setTab] = useState("places");
  const selected = trips.find((trip) => trip._id === selectedId) || null;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await tripsAPI.list();
      setTrips(Array.isArray(result) ? result : []);
    } catch (err) {
      setError(err.message || "Could not load your trips.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const createTrip = async (event) => {
    event.preventDefault();
    if (!newTrip.name.trim()) return;
    if (newTrip.startDate && newTrip.endDate && newTrip.endDate < newTrip.startDate) {
      setError("End date must be on or after the start date.");
      return;
    }
    setSaving(true);
    try {
      const trip = await tripsAPI.create({ name: newTrip.name.trim(), startDate: newTrip.startDate || undefined, endDate: newTrip.endDate || undefined, budget: Number(newTrip.budget) || 0 });
      setTrips((current) => [trip, ...current]);
      setSelectedId(trip._id);
      setNewTrip({ name: "", startDate: "", endDate: "", budget: "" });
      toast("Trip created");
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const addPlace = async (event) => {
    event.preventDefault();
    if (!selected || !place.cityName.trim() || !place.name.trim()) return;
    setSaving(true);
    try {
      const nextStops = [...(selected.stops || [])];
      let stop = nextStops.find((item) => item.cityName.toLowerCase() === place.cityName.trim().toLowerCase());
      if (!stop) { stop = { cityName: place.cityName.trim(), days: 1, activities: [] }; nextStops.push(stop); }
      stop.activities = [...(stop.activities || []), { name: place.name.trim(), type: place.type.trim(), day: Number(place.day) || undefined, cost: Number(place.cost) || 0, duration: Number(place.duration) || undefined, url: place.url.trim() }];
      const updated = await tripsAPI.update(selected._id, { stops: nextStops });
      setTrips((current) => current.map((trip) => trip._id === updated._id ? updated : trip));
      setPlace({ cityName: "", name: "", type: "", day: "", cost: "", duration: "", url: "" });
      toast("Place added to your plan");
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const removePlace = async (stop, activity) => {
    const stops = selected.stops.map((item) => item._id !== stop._id ? item : { ...item, activities: item.activities.filter((entry) => entry._id !== activity._id) }).filter((item) => item.activities.length || item._id !== stop._id);
    try {
      const updated = await tripsAPI.update(selected._id, { stops });
      setTrips((current) => current.map((trip) => trip._id === updated._id ? updated : trip));
    } catch (err) { setError(err.message); }
  };

  const addNote = async (event) => {
    event.preventDefault();
    if (!note.trim()) return;
    try {
      const updatedNotes = await tripsAPI.addNote(selected._id, { text: note.trim() });
      setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, notes: updatedNotes } : trip));
      setNote("");
    } catch (err) { setError(err.message); }
  };

  const addChecklistItem = async (event) => {
    event.preventDefault();
    if (!checkItem.trim()) return;
    try {
      const checklist = await tripsAPI.addItem(selected._id, { item: checkItem.trim(), cat: "misc" });
      setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, checklist } : trip));
      setCheckItem("");
    } catch (err) { setError(err.message); }
  };
  const toggleChecklist = async (item) => {
    try {
      const checklist = await tripsAPI.toggleItem(selected._id, item._id, { packed: !item.packed });
      setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, checklist } : trip));
    } catch (err) { setError(err.message); }
  };
  const deleteTrip = async () => {
    if (!selected || !window.confirm(`Delete “${selected.name}” and its saved plan?`)) return;
    try {
      await tripsAPI.delete(selected._id);
      setTrips((current) => current.filter((trip) => trip._id !== selected._id));
      setSelectedId(null);
    } catch (err) { setError(err.message); }
  };
  const shareTrip = async () => {
    try {
      if (selected.isPublic) {
        await tripsAPI.unshare(selected._id);
        setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, isPublic: false } : trip));
        toast("Trip is private");
        return;
      }
      const result = await tripsAPI.share(selected._id);
      setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, isPublic: true, shareSlug: result.shareSlug } : trip));
      const url = `${window.location.origin}/shared/${result.shareSlug}`;
      try {
        await navigator.clipboard.writeText(url);
        toast("Share link copied");
      } catch {
        toast("Itinerary is shared. Copy the link below.", "warning");
      }
    } catch (err) { setError(err.message); }
  };

  const totalPlannedCost = useMemo(() => (selected?.stops || []).flatMap((stop) => stop.activities || []).reduce((sum, activity) => sum + (Number(activity.cost) || 0), 0), [selected]);

  if (!user) return <section className="mx-auto max-w-3xl px-6 py-32 text-center"><p className="mb-3 text-xs uppercase tracking-[.18em] text-stone-500">Your trip workspace</p><h1 className="font-serif text-4xl">Sign in to plan a trip</h1><p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-stone-600">Save destinations, places, costs, and notes in one plan you can return to.</p><button onClick={() => navigate("/login")} className={`${buttonClass} mt-7`}>Sign in or create an account</button></section>;

  return <section className="mx-auto max-w-6xl px-5 pb-20 pt-28 sm:px-8">
    <header className="mb-10 flex flex-wrap items-end justify-between gap-5 border-b border-stone-200 pb-7">
      <div><p className="mb-2 text-xs uppercase tracking-[.18em] text-stone-500">RoamAround / My trips</p><h1 className="font-serif text-4xl tracking-tight text-stone-950">Plan with what you know.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-stone-600">Keep real places you’ve found in order, see your estimated costs, and save the details you’ll need. Add a Maps or provider link to open the original source.</p></div>
    </header>
    {error && <div role="alert" className="mb-6 flex items-center justify-between border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error">×</button></div>}
    <div className="grid gap-10 lg:grid-cols-[300px_1fr]">
      <aside>
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-[.16em] text-stone-500">Your trips</h2>
        {loading ? <p className="text-sm text-stone-500">Loading saved trips…</p> : trips.length ? <div className="space-y-2">{trips.map((trip) => <button key={trip._id} onClick={() => setSelectedId(trip._id)} className={`w-full border p-3 text-left ${selectedId === trip._id ? "border-stone-900 bg-stone-50" : "border-stone-200 hover:border-stone-500"}`}><span className="block text-sm font-medium text-stone-900">{trip.name}</span><span className="mt-1 block text-xs text-stone-500">{dateLabel(trip.startDate)}{trip.endDate ? ` – ${dateLabel(trip.endDate)}` : ""}</span></button>)}</div> : <p className="mb-4 text-sm leading-6 text-stone-600">No trips yet. Create one to start collecting destinations and places.</p>}
        <form onSubmit={createTrip} className="mt-5 space-y-3 border-t border-stone-200 pt-5"><h3 className="text-sm font-medium text-stone-900">Start a trip</h3><input required aria-label="Trip name" placeholder="Trip name" className={inputClass} value={newTrip.name} onChange={(event) => setNewTrip({ ...newTrip, name: event.target.value })}/><div className="grid grid-cols-2 gap-2"><input aria-label="Start date" type="date" className={inputClass} value={newTrip.startDate} onChange={(event) => setNewTrip({ ...newTrip, startDate: event.target.value })}/><input aria-label="End date" type="date" className={inputClass} value={newTrip.endDate} onChange={(event) => setNewTrip({ ...newTrip, endDate: event.target.value })}/></div><label className="block text-xs text-stone-500">Budget target (optional)<input type="number" min="0" placeholder="0" className={`${inputClass} mt-1`} value={newTrip.budget} onChange={(event) => setNewTrip({ ...newTrip, budget: event.target.value })}/></label><button className={`${buttonClass} w-full`} disabled={saving}>{saving ? "Saving…" : "Create trip"}</button></form>
      </aside>
      <main className="min-w-0">
        {!selected ? <div className="flex min-h-72 items-center justify-center border border-dashed border-stone-300 px-8 text-center"><div><h2 className="font-serif text-2xl text-stone-900">A plan you can actually use</h2><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-stone-600">Add a trip, then put in destinations and places from sources you trust. Your plan stays grounded in details you entered.</p></div></div> : <>
          <div className="border-b border-stone-200 pb-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="font-serif text-3xl text-stone-950">{selected.name}</h2><p className="mt-2 text-sm text-stone-600">{dateLabel(selected.startDate)}{selected.endDate ? ` – ${dateLabel(selected.endDate)}` : ""}</p><p className="mt-2 text-xs text-stone-500">{selected.budget ? `Budget target: ${selected.budget}` : "No budget target"} · Entered place costs: {totalPlannedCost}</p></div><div className="flex gap-2"><button onClick={shareTrip} className={quietButton}>{selected.isPublic ? "Make private" : "Share itinerary"}</button><button onClick={deleteTrip} className="px-3 py-2 text-sm text-red-700 hover:bg-red-50">Delete trip</button></div></div>{selected.isPublic && selected.shareSlug && <div className="mt-3 border border-stone-200 p-3"><p className="mb-2 text-xs text-stone-500">This public link includes itinerary details and place links. Notes and checklist remain private.</p><input readOnly aria-label="Public itinerary link" onFocus={(event) => event.target.select()} value={`${window.location.origin}/shared/${selected.shareSlug}`} className={inputClass}/></div>}</div>
          <div className="my-5 flex gap-1 border-b border-stone-200">{[["places", "Places"], ["notes", "Notes"], ["checklist", "Checklist"]].map(([key, label]) => <button key={key} onClick={() => setTab(key)} className={`border-b-2 px-4 py-3 text-sm ${tab === key ? "border-stone-900 text-stone-950" : "border-transparent text-stone-500 hover:text-stone-900"}`}>{label}</button>)}</div>
          {tab === "places" && <div><div className="mb-6"><h3 className="text-sm font-semibold text-stone-900">Your itinerary</h3>{selected.stops?.length ? <div className="mt-3 space-y-5">{selected.stops.map((stop) => <section key={stop._id} className="border-l border-stone-300 pl-4"><h4 className="mb-1 font-serif text-xl">{stop.cityName}</h4><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`places to visit in ${stop.cityName}`)}`} target="_blank" rel="noreferrer" className="mb-3 inline-block text-xs text-stone-500 underline underline-offset-2">Find more places in Maps ↗</a>{stop.activities?.length ? <ol className="space-y-2">{stop.activities.map((activity, index) => <li key={activity._id} className="flex flex-wrap items-center justify-between gap-3 border border-stone-200 px-3 py-3"><div><p className="text-sm font-medium">{activity.day ? `Day ${activity.day} · ` : `${index + 1}. `}{activity.name}</p><p className="mt-1 text-xs text-stone-500">{[activity.type, activity.duration ? `${activity.duration} min` : "", activity.cost ? `Estimated cost ${activity.cost}` : ""].filter(Boolean).join(" · ") || "No extra details"}</p><div className="flex gap-3">{activity.url && <a href={activity.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs underline underline-offset-2">Open source link</a>}<a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${activity.name}, ${stop.cityName}`)}`} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs underline underline-offset-2">Open in Maps</a></div></div><button onClick={() => removePlace(stop, activity)} className="text-xs text-stone-500 hover:text-red-700">Remove</button></li>)}</ol> : <p className="text-sm text-stone-500">No places added to this destination yet.</p>}</section>)}</div> : <p className="mt-3 text-sm text-stone-600">No destinations yet. Add a place below to begin the itinerary.</p>}</div>
            <form onSubmit={addPlace} className="grid gap-3 border border-stone-200 p-4 sm:grid-cols-2"><div className="sm:col-span-2"><h3 className="text-sm font-semibold">Add a place</h3><p className="mt-1 text-xs leading-5 text-stone-500">Look up current places in Maps, then add the ones you want. Availability and prices are checked at the source.</p></div><div><input required placeholder="Destination or city" aria-label="Destination or city" className={inputClass} value={place.cityName} onChange={(event) => setPlace({ ...place, cityName: event.target.value })}/>{place.cityName.trim() && <a className="mt-2 inline-block text-xs underline underline-offset-2" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`places to visit in ${place.cityName}`)}`} target="_blank" rel="noreferrer">Find places in {place.cityName} on Maps ↗</a>}</div><input required placeholder="Place name" aria-label="Place name" className={inputClass} value={place.name} onChange={(event) => setPlace({ ...place, name: event.target.value })}/><input placeholder="Type (museum, hotel…)" aria-label="Place type" className={inputClass} value={place.type} onChange={(event) => setPlace({ ...place, type: event.target.value })}/><input type="url" placeholder="Source URL (optional)" aria-label="Source URL" className={inputClass} value={place.url} onChange={(event) => setPlace({ ...place, url: event.target.value })}/><input type="number" min="1" placeholder="Trip day (optional)" aria-label="Trip day" className={inputClass} value={place.day} onChange={(event) => setPlace({ ...place, day: event.target.value })}/><input type="number" min="0" placeholder="Estimated cost" aria-label="Estimated cost" className={inputClass} value={place.cost} onChange={(event) => setPlace({ ...place, cost: event.target.value })}/><input type="number" min="0" placeholder="Time needed (minutes)" aria-label="Time needed" className={inputClass} value={place.duration} onChange={(event) => setPlace({ ...place, duration: event.target.value })}/><div className="sm:col-span-2"><button disabled={saving} className={buttonClass}>{saving ? "Saving…" : "Add to itinerary"}</button></div></form>
          </div>}
          {tab === "notes" && <div><form onSubmit={addNote} className="flex gap-2"><input required placeholder="Add a useful note: reservation detail, opening hours, reminder…" className={inputClass} value={note} onChange={(event) => setNote(event.target.value)}/><button className={buttonClass}>Add</button></form><ul className="mt-5 divide-y divide-stone-200">{(selected.notes || []).map((item) => <li key={item._id} className="flex items-start justify-between gap-4 py-3 text-sm"><span className="whitespace-pre-wrap">{item.text}</span><button onClick={async () => { try { const notes = await tripsAPI.deleteNote(selected._id, item._id); setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, notes } : trip)); } catch (err) { setError(err.message); } }} className="text-xs text-stone-500 hover:text-red-700">Remove</button></li>)}</ul></div>}
          {tab === "checklist" && <div><form onSubmit={addChecklistItem} className="flex gap-2"><input required placeholder="Add your own checklist item" className={inputClass} value={checkItem} onChange={(event) => setCheckItem(event.target.value)}/><button className={buttonClass}>Add</button></form><ul className="mt-5 divide-y divide-stone-200">{(selected.checklist || []).map((item) => <li key={item._id} className="flex items-center gap-3 py-3"><input type="checkbox" checked={item.packed} onChange={() => toggleChecklist(item)} aria-label={`Mark ${item.item} ${item.packed ? "not done" : "done"}`}/><span className={`flex-1 text-sm ${item.packed ? "text-stone-400 line-through" : "text-stone-800"}`}>{item.item}</span><button onClick={async () => { try { const checklist = await tripsAPI.deleteItem(selected._id, item._id); setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, checklist } : trip)); } catch (err) { setError(err.message); } }} className="text-xs text-stone-500 hover:text-red-700">Remove</button></li>)}</ul></div>}
        </>}
      </main>
    </div>
  </section>;
}
