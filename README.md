# RoamAround

RoamAround is a personal trip planning workspace. Travelers create a trip, group places they have found by destination, keep source links and their own cost estimates, and save notes and checklists. Shared plans are read-only.

The planner can open a Google Maps search for a destination, but does not have in-app place search or live travel inventory. It does not provide availability, booking, current prices, weather, currency conversion, or automatic itinerary recommendations. Place details come from the traveler. A source link lets them check current information or continue to a provider to book. Budget totals are estimates entered by the traveler.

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

The frontend runs on Vite at port 5173; the backend uses port 5000 by default. Set `VITE_API_URL` locally only if the API is at a different origin. Production requires `MONGODB_URI`, `JWT_SECRET`, and `ALLOWED_ORIGINS` in the backend environment.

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

### Frontend

Deploy `frontend` to Vercel with `frontend` as the project root, `npm run build` as the build command, and `dist` as the output directory. The first deploy can serve the static frontend before the API is connected.

After that deploy, copy its exact HTTPS origin into the backend's `ALLOWED_ORIGINS` value and redeploy the backend. Then add `BACKEND_URL` to Vercel as the backend origin only, such as `https://your-service.onrender.com` (no `/api` suffix or trailing slash), and redeploy the frontend. The checked-in Vercel config proxies `/api/*` through that origin, so browser auth cookies stay same-origin. Leave `VITE_API_URL` unset in Vercel so the frontend uses `/api`. Verify `/api/health`, registration, sign-in, creating a trip, and opening a shared itinerary on the deployed site.

The hosting accounts, database, production secrets, and deployed backend URL are not part of this repository; those must exist before the app can be published and its production connection verified.

## Verify changes

```bash
cd backend
npm test
cd ../frontend
npm run build
```
