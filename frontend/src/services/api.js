// API client for account and user-authored trip data.
const DEFAULT_API_BASE = import.meta.env.PROD ? "/api" : "http://localhost:5000/api";
const normalizeBase = (base) => {
  const value = String(base || DEFAULT_API_BASE).replace(/\/+$/, "");
  return value.endsWith("/api") ? value : `${value}/api`;
};
let apiBasePromise;

export async function resolveApiBase(rawBase = import.meta.env.VITE_API_URL || DEFAULT_API_BASE) {
  const base = normalizeBase(rawBase);
  if (import.meta.env.PROD) return base;
  const origin = base.replace(/\/api$/, "");
  const candidates = [base];
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    const host = origin.replace(/:\d+$/, "");
    for (let port = 5000; port <= 5005; port += 1) {
      const candidate = `${host}:${port}/api`;
      if (!candidates.includes(candidate)) candidates.push(candidate);
    }
  }
  for (const candidate of candidates) {
    try {
      const response = await fetch(`${candidate}/health`, { cache: "no-store", signal: AbortSignal.timeout(400) });
      if (response.ok) return candidate;
    } catch { /* Try the next local backend port. */ }
  }
  return base;
}

const getApiBase = () => (apiBasePromise ||= resolveApiBase());
async function request(method, path, body) {
  const base = await getApiBase();
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "The server could not complete this request.");
  return data;
}

export const authAPI = {
  register: (body) => request("POST", "/auth/register", body),
  login: (body) => request("POST", "/auth/login", body),
  logout: () => request("POST", "/auth/logout"),
  me: () => request("GET", "/auth/me"),
  update: (body) => request("PUT", "/auth/profile", body),
  updatePassword: (body) => request("PUT", "/auth/change-password", body),
  deleteAccount: () => request("DELETE", "/auth/account"),
  forgotPassword: (body) => request("POST", "/auth/forgot-password", body),
  resetPassword: (token, body) => request("PUT", `/auth/reset-password/${encodeURIComponent(token)}`, body),
};

export const tripsAPI = {
  list: () => request("GET", "/trips"),
  create: (body) => request("POST", "/trips", body),
  update: (id, body) => request("PUT", `/trips/${id}`, body),
  delete: (id) => request("DELETE", `/trips/${id}`),
  share: (id) => request("POST", `/trips/${id}/share`),
  unshare: (id) => request("POST", `/trips/${id}/unshare`),
  addNote: (id, body) => request("POST", `/trips/${id}/notes`, body),
  deleteNote: (id, noteId) => request("DELETE", `/trips/${id}/notes/${noteId}`),
  addItem: (id, body) => request("POST", `/trips/${id}/checklist`, body),
  toggleItem: (id, itemId, body) => request("PUT", `/trips/${id}/checklist/${itemId}`, body),
  deleteItem: (id, itemId) => request("DELETE", `/trips/${id}/checklist/${itemId}`),
};

export const sharedTripsAPI = {
  get: (slug) => request("GET", `/shared/${encodeURIComponent(slug)}`),
};
