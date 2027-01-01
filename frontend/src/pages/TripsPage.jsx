import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { tripsAPI } from "../services/api";
import { toast } from "../components/common/Toast";

const inputClass = "w-full border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-stone-900";
const buttonClass = "border border-stone-900 bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50";
const quietButton = "border border-stone-300 px-3 py-2 text-sm text-stone-700 hover:border-stone-900 hover:text-stone-950 disabled:opacity-40";
const dateLabel = (date) => date ? new Date(`${String(date).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Dates not set";
const sortedActivities = (activities = []) => [...activities].sort((a, b) => {
  const left = `${a.scheduledDate || "9999-12-31"}T${a.startTime || "23:59"}`;
  const right = `${b.scheduledDate || "9999-12-31"}T${b.startTime || "23:59"}`;
  return left.localeCompare(right) || (a.order || 0) - (b.order || 0);
});
const escapeICS = (value = "") => String(value).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const toICSDate = (date, time) => `${String(date).replaceAll("-", "")}T${String(time || "09:00").replace(":", "")}00`;

export default function TripsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [trips, setTrips] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searching, setSearching] = useState(false);
  const [selectedPlaceResult, setSelectedPlaceResult] = useState(null);
  const [activityDrafts, setActivityDrafts] = useState({});
  const [budgetDraft, setBudgetDraft] = useState("0");
  const [error, setError] = useState("");
  const [newTrip, setNewTrip] = useState({ name: "", startDate: "", endDate: "", budget: "" });
  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState([]);
  const [place, setPlace] = useState({ cityName: "", name: "", type: "", scheduledDate: "", startTime: "", cost: "", duration: "", url: "", providerPlaceId: "" });
  const [note, setNote] = useState("");
  const [checkItem, setCheckItem] = useState("");
  const [tab, setTab] = useState("places");
  const selected = trips.find((trip) => trip._id === selectedId) || null;

  useEffect(() => { setBudgetDraft(String(selected?.budget || 0)); setActivityDrafts({}); }, [selectedId]);

  const replaceTrip = (updated) => setTrips((current) => current.map((trip) => trip._id === updated._id ? updated : trip));
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await tripsAPI.list();
      const list = Array.isArray(result) ? result : [];
      setTrips(list);
      setSelectedId((current) => current && list.some((trip) => trip._id === current) ? current : list[0]?._id || null);
    } catch (err) { setError(err.message || "Could not load your trips."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const createTrip = async (event) => {
    event.preventDefault();
    if (!newTrip.name.trim()) return;
    if (newTrip.startDate && newTrip.endDate && newTrip.endDate < newTrip.startDate) return setError("End date must be on or after the start date.");
    setSaving(true);
    setError("");
    try {
      const trip = await tripsAPI.create({ name: newTrip.name.trim(), startDate: newTrip.startDate || undefined, endDate: newTrip.endDate || undefined, budget: Number(newTrip.budget) || 0 });
      setTrips((current) => [trip, ...current]);
      setSelectedId(trip._id);
      setNewTrip({ name: "", startDate: "", endDate: "", budget: "" });
      toast("Trip created");
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const searchPlaces = async (event) => {
    event.preventDefault();
    if (searchQuery.trim().length < 3) return setError("Enter at least 3 characters to search places.");
    setSearching(true);
    setError("");
    try {
      const found = await tripsAPI.searchPlaces(searchQuery.trim());
      setResults(Array.isArray(found) ? found : []);
      if (!found?.length) setError("No matching places found. Try a nearby landmark or a more specific search.");
    } catch (err) { setResults([]); setError(err.message || "Place search failed. Try again."); }
    finally { setSearching(false); }
  };

  const choosePlace = (result) => {
    const addressParts = result.address.split(",").map((part) => part.trim()).filter(Boolean);
    setPlace((current) => ({
      ...current,
      name: "",
      cityName: current.cityName || (addressParts.length > 1 ? addressParts.at(-2) : addressParts[0] || ""),
      providerPlaceId: result.id,
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(result.name)}&query_place_id=${encodeURIComponent(result.id)}`,
    }));
    setSelectedPlaceResult(result);
    setResults([]);
    setSearchQuery("");
  };

  const addPlace = async (event) => {
    event.preventDefault();
    if (!selected || !place.cityName.trim() || !place.name.trim()) return;
    if (place.scheduledDate && selected.startDate && place.scheduledDate < selected.startDate) return setError("Visit date must be on or after the trip start date.");
    if (place.scheduledDate && selected.endDate && place.scheduledDate > selected.endDate) return setError("Visit date must be on or before the trip end date.");
    setSaving(true);
    setError("");
    try {
      const nextStops = (selected.stops || []).map((stop) => ({ ...stop, activities: [...(stop.activities || [])] }));
      let stop = nextStops.find((item) => item.cityName.toLowerCase() === place.cityName.trim().toLowerCase());
      if (!stop) { stop = { cityName: place.cityName.trim(), days: 1, activities: [] }; nextStops.push(stop); }
      stop.activities.push({ name: place.name.trim(), type: place.type.trim(), scheduledDate: place.scheduledDate || undefined, startTime: place.startTime || undefined, order: stop.activities.length, cost: Number(place.cost) || 0, duration: Number(place.duration) || undefined, url: place.url.trim(), providerPlaceId: place.providerPlaceId || undefined });
      const updated = await tripsAPI.update(selected._id, { stops: nextStops });
      replaceTrip(updated);
      setPlace({ cityName: "", name: "", type: "", scheduledDate: "", startTime: "", cost: "", duration: "", url: "", providerPlaceId: "" });
      setSelectedPlaceResult(null);
      toast("Place added to your plan");
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const updateStops = async (stops, successMessage) => {
    setSaving(true);
    setError("");
    try { replaceTrip(await tripsAPI.update(selected._id, { stops })); if (successMessage) toast(successMessage); }
    catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };
  const editActivity = (stop, activity, changes) => updateStops(selected.stops.map((item) => item._id !== stop._id ? item : { ...item, activities: item.activities.map((entry) => entry._id === activity._id ? { ...entry, ...changes } : entry) }));
  const removePlace = (stop, activity) => updateStops(selected.stops.map((item) => item._id !== stop._id ? item : { ...item, activities: item.activities.filter((entry) => entry._id !== activity._id) }).filter((item) => item.activities.length || item._id !== stop._id), "Place removed");
  const moveActivity = (stop, activity, offset) => {
    const ordered = sortedActivities(stop.activities || []).map((entry) => ({ ...entry }));
    const index = ordered.findIndex((entry) => entry._id === activity._id);
    const nextIndex = index + offset;
    if (nextIndex < 0 || nextIndex >= ordered.length) return;
    const first = ordered[index];
    const second = ordered[nextIndex];
    [first.scheduledDate, second.scheduledDate] = [second.scheduledDate, first.scheduledDate];
    [first.startTime, second.startTime] = [second.startTime, first.startTime];
    [ordered[index], ordered[nextIndex]] = [second, first];
    updateStops(selected.stops.map((item) => item._id === stop._id ? { ...item, activities: ordered.map((entry, order) => ({ ...entry, order })) } : item), "Visit order updated");
  };

  const addNote = async (event) => {
    event.preventDefault();
    if (!note.trim()) return;
    setSaving(true);
    try { const notes = await tripsAPI.addNote(selected._id, { text: note.trim() }); setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, notes } : trip)); setNote(""); }
    catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };
  const addChecklistItem = async (event) => {
    event.preventDefault();
    if (!checkItem.trim()) return;
    setSaving(true);
    try { const checklist = await tripsAPI.addItem(selected._id, { item: checkItem.trim(), cat: "misc" }); setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, checklist } : trip)); setCheckItem(""); }
    catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };
  const saveBudget = async (event) => {
    event.preventDefault();
    if (!selected || Number(budgetDraft) < 0) return;
    setSaving(true);
    setError("");
    try { replaceTrip(await tripsAPI.update(selected._id, { budget: Number(budgetDraft) || 0 })); toast("Budget updated"); }
    catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };
  const toggleChecklist = async (item) => {
    try { const checklist = await tripsAPI.toggleItem(selected._id, item._id, { packed: !item.packed }); setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, checklist } : trip)); }
    catch (err) { setError(err.message); }
  };
  const deleteTrip = async () => {
    if (!selected || !window.confirm(`Delete “${selected.name}” and its saved plan?`)) return;
    try { await tripsAPI.delete(selected._id); const remaining = trips.filter((trip) => trip._id !== selected._id); setTrips(remaining); setSelectedId(remaining[0]?._id || null); toast("Trip deleted"); }
    catch (err) { setError(err.message); }
  };
  const shareTrip = async () => {
    try {
      if (selected.isPublic) { await tripsAPI.unshare(selected._id); setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, isPublic: false } : trip)); toast("Trip is private"); return; }
      const result = await tripsAPI.share(selected._id);
      setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, isPublic: true, shareSlug: result.shareSlug } : trip));
      try { await navigator.clipboard.writeText(`${window.location.origin}/shared/${result.shareSlug}`); toast("Share link copied"); }
      catch { toast("Itinerary is shared. Copy the link below.", "warning"); }
    } catch (err) { setError(err.message); }
  };

  const activities = useMemo(() => (selected?.stops || []).flatMap((stop) => (stop.activities || []).map((activity) => ({ ...activity, cityName: stop.cityName }))), [selected]);
  const totalPlannedCost = activities.reduce((sum, activity) => sum + (Number(activity.cost) || 0), 0);
  const scheduled = activities.filter((activity) => activity.scheduledDate && activity.startTime).sort((a, b) => `${a.scheduledDate}T${a.startTime}`.localeCompare(`${b.scheduledDate}T${b.startTime}`));
  const conflicts = scheduled.slice(1).filter((activity, index) => {
    const previous = scheduled[index];
    if (previous.scheduledDate !== activity.scheduledDate) return false;
    const previousEnd = previous.startTime.split(":").reduce((h, m) => Number(h) * 60 + Number(m), 0) + Number(previous.duration || 60);
    const currentStart = activity.startTime.split(":").reduce((h, m) => Number(h) * 60 + Number(m), 0);
    return currentStart < previousEnd;
  });

  const exportCalendar = () => {
    const events = activities.filter((activity) => activity.scheduledDate && activity.startTime).map((activity) => {
      const duration = Math.max(15, Number(activity.duration) || 60);
      const [hour, minute] = activity.startTime.split(":").map(Number);
      const end = new Date(`${activity.scheduledDate}T${activity.startTime}:00`);
      end.setMinutes(end.getMinutes() + duration);
      return ["BEGIN:VEVENT", `UID:${activity._id || `${selected._id}-${activity.name}`}@roamaround`, `DTSTART:${toICSDate(activity.scheduledDate, activity.startTime)}`, `DTEND:${toICSDate(activity.scheduledDate, `${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`)}`, `SUMMARY:${escapeICS(activity.name)}`, `LOCATION:${escapeICS(activity.cityName)}`, "END:VEVENT"].join("\r\n");
    });
    const content = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RoamAround//Trip Planner//EN", ...events, "END:VCALENDAR"].join("\r\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `${selected.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-itinerary.ics`; link.click(); URL.revokeObjectURL(url);
  };

  if (!user) return <section className="mx-auto max-w-3xl px-6 py-32 text-center"><p className="mb-3 text-xs uppercase tracking-[.18em] text-stone-500">Your trip workspace</p><h1 className="font-serif text-4xl">Sign in to plan a trip</h1><p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-stone-600">Save destinations, places, costs, and notes in one plan you can return to.</p><button onClick={() => navigate("/login")} className={`${buttonClass} mt-7`}>Sign in or create an account</button></section>;

  return <section className="page-frame mx-auto max-w-6xl px-5 pb-20 pt-28 sm:px-8">
    <header className="travel-page-header line-panel mb-8 flex flex-wrap items-end justify-between gap-5 border"><div><p className="page-kicker mb-2 text-xs uppercase tracking-[.18em] text-stone-500">RoamAround / My trips</p><h1 className="font-serif text-4xl tracking-tight text-stone-950">Plan with what you know.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-stone-600">Find real places, give every visit its own date and time, and keep costs and trip details together.</p></div></header>
    {error && <div role="alert" className="mb-6 flex items-center justify-between gap-4 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error">×</button></div>}
    <div className="grid gap-10 lg:grid-cols-[300px_1fr]">
      <aside className="trip-sidebar line-panel h-fit border p-4">
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-[.16em] text-stone-500">Your trips</h2>
        {loading ? <div role="status" className="space-y-2"><div className="h-14 animate-pulse border border-stone-200 bg-stone-50"/><div className="h-14 animate-pulse border border-stone-200 bg-stone-50"/></div> : trips.length ? <div className="space-y-2">{trips.map((trip) => <button key={trip._id} onClick={() => setSelectedId(trip._id)} className={`w-full border p-3 text-left transition ${selectedId === trip._id ? "border-[#7e9077] bg-[#f1f4ee] shadow-[inset_3px_0_0_#526653]" : "border-stone-200 bg-white hover:border-[#aab6a3] hover:bg-[#fafbf8]"}`}><span className="block text-sm font-medium text-stone-900">{trip.name}</span><span className="mt-1 block text-xs text-stone-500">{dateLabel(trip.startDate)}{trip.endDate ? ` – ${dateLabel(trip.endDate)}` : ""}</span></button>)}</div> : <p className="mb-4 text-sm leading-6 text-stone-600">No trips yet. Create one to start collecting destinations and places.</p>}
        {!loading && <form onSubmit={createTrip} className="mt-5 space-y-3 border-t border-stone-200 pt-5"><h3 className="text-sm font-medium text-stone-900">Start a trip</h3><input required aria-label="Trip name" placeholder="Trip name" className={inputClass} value={newTrip.name} onChange={(event) => setNewTrip({ ...newTrip, name: event.target.value })}/><div className="grid grid-cols-2 gap-2"><input aria-label="Start date" type="date" className={inputClass} value={newTrip.startDate} onChange={(event) => setNewTrip({ ...newTrip, startDate: event.target.value })}/><input aria-label="End date" type="date" className={inputClass} value={newTrip.endDate} onChange={(event) => setNewTrip({ ...newTrip, endDate: event.target.value })}/></div><label className="block text-xs text-stone-500">Budget target (optional)<input type="number" min="0" step="0.01" placeholder="0" className={`${inputClass} mt-1`} value={newTrip.budget} onChange={(event) => setNewTrip({ ...newTrip, budget: event.target.value })}/></label><button className={`${buttonClass} w-full`} disabled={saving}>{saving ? "Saving…" : "Create trip"}</button></form>}
      </aside>
      <main className="min-w-0">
        {loading ? <div className="min-h-72 animate-pulse border border-stone-200 bg-stone-50" role="status" aria-label="Loading trip"/> : !selected ? <div className="flex min-h-72 items-center justify-center border border-dashed border-stone-300 px-8 text-center"><div><h2 className="font-serif text-2xl text-stone-900">A plan you can actually use</h2><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-stone-600">Create a trip, then search real places and arrange your visits by date and time.</p></div></div> : <>
          <div className="border-b border-stone-200 pb-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="font-serif text-3xl text-stone-950">{selected.name}</h2><p className="mt-2 text-sm text-stone-600">{dateLabel(selected.startDate)}{selected.endDate ? ` – ${dateLabel(selected.endDate)}` : ""}</p><p className="mt-2 text-xs text-stone-500">Budget: {Number(selected.budget || 0).toLocaleString()} · Planned place costs: {totalPlannedCost.toLocaleString()} · {activities.length} places</p></div><div className="flex flex-wrap gap-2">{activities.some((activity) => activity.scheduledDate && activity.startTime) && <button onClick={exportCalendar} className={quietButton}>Export calendar</button>}<button onClick={shareTrip} className={quietButton}>{selected.isPublic ? "Make private" : "Share itinerary"}</button><button onClick={deleteTrip} className="px-3 py-2 text-sm text-red-700 hover:bg-red-50">Delete trip</button></div></div>
            <form onSubmit={saveBudget} className="mt-4 flex max-w-sm items-end gap-2"><label className="flex-1 text-xs text-stone-500">Budget target<input aria-label="Budget target" type="number" min="0" step="0.01" className={`${inputClass} mt-1`} value={budgetDraft} onChange={(event) => setBudgetDraft(event.target.value)}/></label><button disabled={saving} className={quietButton}>Save budget</button></form>
            {Number(selected.budget) > 0 && <div className="mt-3"><div className="mb-1 flex justify-between text-xs text-stone-500"><span>Estimated budget used</span><span>{Math.min(100, Math.round(totalPlannedCost / selected.budget * 100))}%</span></div><div className="h-1.5 bg-stone-100"><div className={`h-full ${totalPlannedCost > selected.budget ? "bg-red-600" : "bg-stone-800"}`} style={{ width: `${Math.min(100, totalPlannedCost / selected.budget * 100)}%` }}/></div>{totalPlannedCost > selected.budget && <p className="mt-1 text-xs text-red-700">Entered costs are above your budget target.</p>}</div>}
            {conflicts.length > 0 && <p role="status" className="mt-4 border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Schedule conflict: at least one visit starts before the previous visit’s planned duration ends. Adjust the times below.</p>}
            {selected.isPublic && selected.shareSlug && <div className="mt-3 border border-stone-200 p-3"><p className="mb-2 text-xs text-stone-500">This public link includes itinerary details and place links. Private notes and checklist remain private.</p><input readOnly aria-label="Public itinerary link" onFocus={(event) => event.target.select()} value={`${window.location.origin}/shared/${selected.shareSlug}`} className={inputClass}/></div>}
          </div>
          <div className="my-5 flex gap-1 border-b border-stone-200">{[["places", "Itinerary"], ["notes", "Notes"], ["checklist", "Checklist"]].map(([key, label]) => <button key={key} onClick={() => setTab(key)} className={`border-b-2 px-4 py-3 text-sm ${tab === key ? "border-stone-900 text-stone-950" : "border-transparent text-stone-500 hover:text-stone-900"}`}>{label}</button>)}</div>
          {tab === "places" && <div>
            <div className="mb-6"><h3 className="text-sm font-semibold text-stone-900">Your itinerary</h3><p className="mt-1 text-xs text-stone-500">Set any date and time. Use the arrows to move a visit and swap its schedule slot within a destination.</p>{selected.stops?.length ? <div className="mt-4 space-y-6">{selected.stops.map((stop) => <section key={stop._id} className="border-l border-stone-300 pl-4"><h4 className="mb-3 font-serif text-xl">{stop.cityName}</h4>{stop.activities?.length ? <ol className="space-y-3">{sortedActivities(stop.activities).map((activity, index, ordered) => { const draft = activityDrafts[activity._id] || {}; return <li key={activity._id} className="line-card border p-3 sm:p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-sm font-medium">{activity.name}</p><p className="mt-1 text-xs text-stone-500">{activity.type || "Place"}{!activity.scheduledDate && activity.day ? ` · Day ${activity.day}` : ""}{activity.cost ? ` · Cost ${Number(activity.cost).toLocaleString()}` : ""}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{activity.url && <a href={activity.url} target="_blank" rel="noreferrer" className="text-xs underline underline-offset-2">Open place in Google Maps ↗</a>}{activity.providerPlaceId && <span className="text-[10px] text-stone-400">Place reference saved for lookup</span>}</div></div><div className="flex items-center gap-1"><button type="button" disabled={index === 0 || saving} onClick={() => moveActivity(stop, activity, -1)} className={quietButton} aria-label={`Move ${activity.name} earlier`}>↑</button><button type="button" disabled={index === ordered.length - 1 || saving} onClick={() => moveActivity(stop, activity, 1)} className={quietButton} aria-label={`Move ${activity.name} later`}>↓</button><button type="button" onClick={() => removePlace(stop, activity)} className="px-2 py-2 text-xs text-stone-500 hover:text-red-700">Remove</button></div></div><div className="mt-3 grid gap-2 sm:grid-cols-3"><label className="text-[11px] text-stone-500">Visit date<input type="date" aria-label={`${activity.name} visit date`} className={`${inputClass} mt-1`} value={draft.scheduledDate ?? activity.scheduledDate ?? ""} onChange={(event) => setActivityDrafts((current) => ({ ...current, [activity._id]: { ...current[activity._id], scheduledDate: event.target.value } }))} onBlur={(event) => { editActivity(stop, activity, { scheduledDate: event.target.value || undefined }); setActivityDrafts((current) => { const next = { ...current }; delete next[activity._id]; return next; }); }}/></label><label className="text-[11px] text-stone-500">Start time<input type="time" aria-label={`${activity.name} start time`} className={`${inputClass} mt-1`} value={draft.startTime ?? activity.startTime ?? ""} onChange={(event) => setActivityDrafts((current) => ({ ...current, [activity._id]: { ...current[activity._id], startTime: event.target.value } }))} onBlur={(event) => { editActivity(stop, activity, { startTime: event.target.value || undefined }); setActivityDrafts((current) => { const next = { ...current }; delete next[activity._id]; return next; }); }}/></label><label className="text-[11px] text-stone-500">Time needed (minutes)<input type="number" min="15" step="15" aria-label={`${activity.name} duration`} className={`${inputClass} mt-1`} value={draft.duration ?? activity.duration ?? ""} onChange={(event) => setActivityDrafts((current) => ({ ...current, [activity._id]: { ...current[activity._id], duration: event.target.value } }))} onBlur={(event) => { editActivity(stop, activity, { duration: Number(event.target.value) || undefined }); setActivityDrafts((current) => { const next = { ...current }; delete next[activity._id]; return next; }); }}/></label></div></li>; })}</ol> : <p className="text-sm text-stone-500">No places in this destination yet.</p>}</section>)}</div> : <p className="mt-3 text-sm text-stone-600">No destinations yet. Search for a real place below to begin the itinerary.</p>}</div>
            <form onSubmit={searchPlaces} className="line-panel border p-4"><label className="text-sm font-semibold text-stone-900" htmlFor="place-search">Find a real place</label><p className="mb-3 mt-1 text-xs leading-5 text-stone-500">Search Google Places, then choose a result to add it to your trip. Results are checked live.</p><div className="flex flex-col gap-2 sm:flex-row"><input id="place-search" required minLength="3" placeholder="Place, attraction, restaurant, or address" className={inputClass} value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)}/><button className={`${buttonClass} shrink-0`} disabled={searching}>{searching ? "Searching…" : "Search places"}</button></div>{results.length > 0 && <div className="mt-3 divide-y divide-stone-200 border border-stone-200" role="listbox" aria-label="Place search results">{results.map((result) => <button type="button" role="option" aria-selected="false" key={result.id} onClick={() => choosePlace(result)} className="block w-full px-3 py-3 text-left hover:bg-stone-50"><span className="block text-sm font-medium">{result.name}</span><span className="mt-1 block text-xs text-stone-500">{result.address}</span></button>)}</div>}<p className="mt-2 text-right text-[10px] text-stone-400">Powered by Google Maps</p></form>
            {selectedPlaceResult && <div className="mt-3 border border-stone-200 bg-stone-50 p-3"><p className="text-xs uppercase tracking-wide text-stone-500">Selected place · Google Maps</p><p className="mt-1 text-sm font-medium">{selectedPlaceResult.name}</p><p className="mt-1 text-xs text-stone-500">{selectedPlaceResult.address}</p></div>}
            <form onSubmit={addPlace} className="line-panel mt-3 grid gap-3 border p-4 sm:grid-cols-2"><div className="sm:col-span-2"><h3 className="text-sm font-semibold">Add selected place to your itinerary</h3><p className="mt-1 text-xs leading-5 text-stone-500">Give the stop a label for your plan. The selected place ID and the schedule you choose are saved.</p></div><input required placeholder="Destination or city" aria-label="Destination or city" className={inputClass} value={place.cityName} onChange={(event) => setPlace({ ...place, cityName: event.target.value })}/><input required placeholder="Your label for this place" aria-label="Your label for this place" className={inputClass} value={place.name} onChange={(event) => setPlace({ ...place, name: event.target.value })}/><input placeholder="Type (museum, hotel…)" aria-label="Place type" className={inputClass} value={place.type} onChange={(event) => setPlace({ ...place, type: event.target.value })}/><input type="url" placeholder="Source URL (optional)" aria-label="Source URL (optional)" className={inputClass} value={place.url} onChange={(event) => setPlace({ ...place, url: event.target.value })}/><label className="text-xs text-stone-500">Visit date<input type="date" aria-label="Visit date" className={`${inputClass} mt-1`} value={place.scheduledDate} onChange={(event) => setPlace({ ...place, scheduledDate: event.target.value })}/></label><label className="text-xs text-stone-500">Start time<input type="time" aria-label="Start time" className={`${inputClass} mt-1`} value={place.startTime} onChange={(event) => setPlace({ ...place, startTime: event.target.value })}/></label><input type="number" min="0" step="0.01" placeholder="Estimated cost" aria-label="Estimated cost" className={inputClass} value={place.cost} onChange={(event) => setPlace({ ...place, cost: event.target.value })}/><input type="number" min="15" step="15" placeholder="Time needed (minutes)" aria-label="Time needed (minutes)" className={inputClass} value={place.duration} onChange={(event) => setPlace({ ...place, duration: event.target.value })}/><div className="sm:col-span-2"><button disabled={saving} className={buttonClass}>{saving ? "Saving…" : "Add to itinerary"}</button></div></form>
          </div>}
          {tab === "notes" && <div><form onSubmit={addNote} className="flex gap-2"><input required placeholder="Add a useful note: reservation detail, opening hours, reminder…" className={inputClass} value={note} onChange={(event) => setNote(event.target.value)}/><button disabled={saving} className={buttonClass}>Add</button></form><ul className="mt-5 divide-y divide-stone-200">{(selected.notes || []).map((item) => <li key={item._id} className="flex items-start justify-between gap-4 py-3 text-sm"><span className="whitespace-pre-wrap">{item.text}</span><button onClick={async () => { try { const notes = await tripsAPI.deleteNote(selected._id, item._id); setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, notes } : trip)); } catch (err) { setError(err.message); } }} className="text-xs text-stone-500 hover:text-red-700">Remove</button></li>)}</ul>{!selected.notes?.length && <p className="mt-4 text-sm text-stone-500">No notes yet.</p>}</div>}
          {tab === "checklist" && <div><form onSubmit={addChecklistItem} className="flex gap-2"><input required placeholder="Add your own checklist item" className={inputClass} value={checkItem} onChange={(event) => setCheckItem(event.target.value)}/><button disabled={saving} className={buttonClass}>Add</button></form><ul className="mt-5 divide-y divide-stone-200">{(selected.checklist || []).map((item) => <li key={item._id} className="flex items-center gap-3 py-3"><input type="checkbox" checked={item.packed} onChange={() => toggleChecklist(item)} aria-label={`Mark ${item.item} ${item.packed ? "not done" : "done"}`}/><span className={`flex-1 text-sm ${item.packed ? "text-stone-400 line-through" : "text-stone-800"}`}>{item.item}</span><button onClick={async () => { try { const checklist = await tripsAPI.deleteItem(selected._id, item._id); setTrips((current) => current.map((trip) => trip._id === selected._id ? { ...trip, checklist } : trip)); } catch (err) { setError(err.message); } }} className="text-xs text-stone-500 hover:text-red-700">Remove</button></li>)}</ul>{!selected.checklist?.length && <p className="mt-4 text-sm text-stone-500">No checklist items yet.</p>}</div>}
        </>}
      </main>
    </div>
  </section>;
}
