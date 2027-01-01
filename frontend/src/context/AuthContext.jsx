import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { authAPI } from "../services/api";

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(async () => {
    try {
      // Clears the httpOnly cookie server-side. Best-effort — even if this
      // network call fails, we still drop the user from local state below.
      await authAPI.logout();
    } catch {
      // ignore — logging out locally still happens
    } finally {
      setUser(null);
    }
  }, []);

  // ── Initial auth check ────────────────────────────────────
  // No token to read from localStorage anymore: the httpOnly cookie (if
  // any) is sent automatically by the browser, so we just ask the
  // backend who we are. A failure here just means "not logged in".
  useEffect(() => {
    authAPI.me()
      .then((u) => setUser(u))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const { user: u } = await authAPI.login({ email, password });
    setUser(u);
    return u;
  };

  const register = async (name, email, password) => {
    const { user: u } = await authAPI.register({ name, email, password });
    setUser(u);
    return u;
  };

  const updateProfile = async (updates) => {
    const updated = await authAPI.update(updates);
    setUser(updated);
    return updated;
  };

  return (
    <AuthCtx.Provider value={{ user, loading, login, register, logout, updateProfile }}>
      {children}
    </AuthCtx.Provider>
  );
}
