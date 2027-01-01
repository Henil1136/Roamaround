const Trip = require("../models/Trip");

const toolDefinitions = [
  { type: "web_search" },
  { type: "function", name: "get_weather_forecast", description: "Get current forecast data for a city. Forecast availability is limited to the next 16 days.", strict: true, parameters: { type: "object", properties: { location: { type: "string" } }, required: ["location"], additionalProperties: false } },
  { type: "function", name: "get_travel_time", description: "Estimate route distance and travel time between two places for driving, walking, or transit. Use for trip schedule planning.", strict: true, parameters: { type: "object", properties: { origin: { type: "string" }, destination: { type: "string" }, mode: { type: "string", enum: ["DRIVE", "WALK", "TRANSIT"] } }, required: ["origin", "destination", "mode"], additionalProperties: false } },
  { type: "function", name: "get_my_itinerary", description: "Read the authenticated traveler's saved trips. Only the user's own trips are available.", strict: true, parameters: { type: "object", properties: { tripId: { type: ["string", "null"] } }, required: ["tripId"], additionalProperties: false } },
];

async function getWeather(location) {
  location = String(location || "").trim().slice(0, 120);
  const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geoUrl.search = new URLSearchParams({ name: location, count: "1", language: "en", format: "json" });
  const geoResponse = await fetch(geoUrl, { signal: AbortSignal.timeout(8000) });
  if (!geoResponse.ok) throw new Error("Weather location lookup failed.");
  const match = (await geoResponse.json()).results?.[0];
  if (!match) return { message: `No weather location matched ${location}.` };
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({ latitude: String(match.latitude), longitude: String(match.longitude), timezone: "auto", forecast_days: "16", current: "temperature_2m,apparent_temperature,precipitation,wind_speed_10m,weather_code", daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max" });
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Weather forecast is temporarily unavailable.");
  return { location: `${match.name}, ${match.country}`, forecast: await response.json() };
}

async function getTravelTime(origin, destination, mode) {
  if (!process.env.GOOGLE_MAPS_API_KEY) return { error: "Google Routes is not configured." };
  const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY, "X-Goog-FieldMask": "routes.duration,routes.distanceMeters" },
    body: JSON.stringify({ origin: { address: String(origin).slice(0, 160) }, destination: { address: String(destination).slice(0, 160) }, travelMode: mode, units: "METRIC" }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return { error: data.error?.message || "Route estimate is unavailable." };
  const route = data.routes?.[0];
  return route ? { duration: route.duration, distanceMeters: route.distanceMeters, travelMode: mode } : { message: "No route was found for these locations." };
}

async function runTool(name, args, userId) {
  if (name === "get_weather_forecast") return getWeather(args.location);
  if (name === "get_travel_time") return getTravelTime(args.origin, args.destination, args.mode);
  if (name === "get_my_itinerary") {
    const query = { user: userId };
    if (args.tripId) query._id = args.tripId;
    const trips = await Trip.find(query).select("name startDate endDate budget stops").limit(args.tripId ? 1 : 5).lean();
    return trips.map((trip) => ({ name: trip.name, startDate: trip.startDate, endDate: trip.endDate, budget: trip.budget, stops: trip.stops?.map((stop) => ({ cityName: stop.cityName, activities: stop.activities?.map((activity) => ({ name: activity.name, scheduledDate: activity.scheduledDate, startTime: activity.startTime, duration: activity.duration, cost: activity.cost })) })) }));
  }
  return { error: "Unknown assistant tool." };
}

const extractAnswer = (response) => {
  const answer = response.output_text || "I could not prepare an answer from the available information.";
  const sources = (response.output || []).flatMap((item) => item.content || []).flatMap((content) => content.annotations || [])
    .filter((annotation) => annotation.type === "url_citation" && annotation.url)
    .map((annotation) => ({ title: annotation.title || annotation.url, url: annotation.url }))
    .filter((source, index, list) => list.findIndex((item) => item.url === source.url) === index).slice(0, 8);
  return { answer, sources };
};

exports.chat = async (req, res, next) => {
  try {
    const message = String(req.body.message || "").trim();
    if (message.length < 2 || message.length > 2000) return res.status(400).json({ message: "Your question must be between 2 and 2000 characters." });
    if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_MODEL) return res.status(503).json({ message: "RoamAround AI is not configured yet. Set OPENAI_API_KEY and OPENAI_MODEL on the backend." });
    const interests = req.user.interests?.length ? req.user.interests.join(", ") : "not set yet";
    const input = [];
    if (Array.isArray(req.body.history)) {
      for (const item of req.body.history.slice(-8)) {
        if (["user", "assistant"].includes(item?.role) && typeof item.content === "string" && item.content.length <= 2000) input.push({ role: item.role, content: item.content });
      }
    }
    input.push({ role: "user", content: message });
    const instructions = `You are RoamAround's travel planning assistant. Be practical, concise, and transparent about uncertainty. The authenticated traveler's saved interests are: ${interests}. Use web search for current place research and official travel advisories, and cite sources. Use get_weather_forecast for weather and get_travel_time for route estimates. The Explore tab is the source for live Google Places listings and RoamAround community ratings; do not invent or claim to have queried its listings. Never invent reviews, live hotel prices, bookings, opening hours, safety notices, or forecast details. Google Places price levels are broad categories, not exact prices. State when forecast dates are beyond 16 days and do not present seasonal patterns as a forecast. You may read only the authenticated user's itinerary via get_my_itinerary. Do not change trips, book anything, or claim to have done so. Distinguish RoamAround community feedback from third-party Google ratings.`;
    const tools = toolDefinitions;
    const ask = async (body) => {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: process.env.OPENAI_MODEL, instructions, tools, store: false, ...body }),
        signal: AbortSignal.timeout(45000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { const error = new Error(data.error?.message || "The AI assistant is temporarily unavailable."); error.status = response.status; throw error; }
      return data;
    };
    let conversationInput = [...input];
    let response = await ask({ input: conversationInput });
    for (let turn = 0; turn < 4; turn += 1) {
      const calls = (response.output || []).filter((item) => item.type === "function_call");
      if (!calls.length) return res.json(extractAnswer(response));
      const outputs = [];
      for (const call of calls) {
        let result;
        try { result = await runTool(call.name, JSON.parse(call.arguments || "{}"), req.user._id); }
        catch (error) { result = { error: error.message || "Tool request failed." }; }
        outputs.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(result) });
      }
      conversationInput = [...conversationInput, ...(response.output || []), ...outputs];
      response = await ask({ input: conversationInput });
    }
    return res.status(502).json({ message: "The assistant reached its tool-call limit. Please narrow the question and try again." });
  } catch (error) { if (error.name === "TimeoutError" || error.name === "AbortError") return res.status(504).json({ message: "The assistant took too long. Try a shorter question." }); next(error); }
};
