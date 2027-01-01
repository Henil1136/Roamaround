# RoamAround

RoamAround is a personal trip planning workspace. Travelers create trips, find real places, set a date and time for each visit, reorder visits, track their own cost estimates, and save notes and checklists. Shared plans are read-only and can be exported to a calendar file.

Explore uses live Google Places API (New) listings, browser location for an optional nearby sort, and separate RoamAround member likes and reviews. Google ratings and price levels are provider data; member feedback is stored in RoamAround. The trip planner stores selected place IDs and the traveler's own labels and schedule, not copied Google place details. RoamAround does not provide hotel availability or live rates, booking, currency conversion, or automatic itinerary changes. Budget totals are estimates entered by the traveler.

## Project structure

```text
backend/    Express API, MongoDB models, authentication and trip endpoints
frontend/   React app built with Vite and Tailwind CSS
```

## Run locally

Requirements: Node.js 22.12+ and a reachable MongoDB instance.

1. In `backend`, copy `.env.example` to `.env`.
2. Set `JWT_SECRET` to a private random value of at least 32 characters. `MONGODB_URI` defaults to a local database for development.
3. Install and run the backend:

   ```bash
   cd backend
   npm ci
   npm run dev
   ```

4. In a second terminal, install and run the frontend:

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

The frontend runs on Vite at port 5173; the backend uses port 5000 by default. Set `VITE_API_URL` locally only if the API is at a different origin. Production requires `MONGODB_URI`, `JWT_SECRET`, and `ALLOWED_ORIGINS` in the backend environment. Live place search requires `GOOGLE_MAPS_API_KEY`, and the AI planner requires `OPENAI_API_KEY` and a compatible `OPENAI_MODEL`; keep all three in the backend environment only.

There is no catalog seed command. A new database starts without sample destinations, places, bookings, or user trips. Each account sees the trips and planning details that account creates.

## Deploy

### Backend

Deploy `backend` as a Node web service (for example, a Render Web Service):

- Root directory: `backend`
- Build command: `npm ci`
- Start command: `npm start`
- Health check: `/api/health`
- Runtime: Node.js 22.12 or newer

Connect a hosted MongoDB database and set `MONGODB_URI`, `JWT_SECRET`, `NODE_ENV=production`, and `ALLOWED_ORIGINS` in the backend host. `ALLOWED_ORIGINS` must be the exact deployed frontend origin. Let the host provide `PORT`.

Enable Places API (New) and Routes API in Google Maps Platform, configure billing and usage quotas, and add `GOOGLE_MAPS_API_KEY` to the backend host. Keep the key out of the frontend and repository. Restrict the key to the required APIs where your hosting setup permits.

The Explore page stores traveler-selected interests, saved place IDs, member likes, and member-written reviews. Google provider ratings, prices, addresses, and search-result details are never persisted as RoamAround content. Google's broad price level is not a live nightly or menu quote. Browser location is used only for a requested nearby search and is not saved.

The AI planner uses OpenAI's Responses API from the backend with web search and server-side tools for Google Routes, Open-Meteo forecasts, and the signed-in user's own itinerary. Google Places exploration stays separate so Google place content isn't copied into the AI prompt. Set `OPENAI_API_KEY` and a model that supports Responses API tools on the backend. The assistant is rate-limited and cannot change trips or book travel. Open-Meteo's free endpoint is for non-commercial use and requires attribution; use an appropriate customer plan for commercial use or higher volume.

### Frontend

Deploy `frontend` to Vercel with `frontend` as the project root, `npm run build` as the build command, and `dist` as the output directory. The first deploy can serve the static frontend before the API is connected.

After that deploy, copy its exact HTTPS origin into the backend's `ALLOWED_ORIGINS` value and redeploy the backend. Then add `BACKEND_URL` to Vercel as the backend origin only, such as `https://your-service.onrender.com` (no `/api` suffix or trailing slash), and redeploy the frontend. The checked-in Vercel config proxies `/api/*` through that origin, so browser auth cookies stay same-origin. Leave `VITE_API_URL` unset in Vercel so the frontend uses `/api`. Verify `/api/health`, registration, sign-in, creating a trip, and opening a shared itinerary on the deployed site.

The hosting accounts, database, production secrets, and deployed backend URL are not part of this repository; those must exist before the app can be published and its production connection verified.

## Continuous integration

GitHub Actions runs the backend test suite and builds the frontend on pushes and pull requests. The workflow is in `.github/workflows/ci.yml`.

## Verify changes

```bash
cd backend
npm test
cd ../frontend
npm run build
```
