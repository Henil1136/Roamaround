import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, useLocation, useNavigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Navbar from "./components/layout/Navbar";
import PageFooter from "./components/common/PageFooter";
import Toast from "./components/common/Toast";

const HomePage = lazy(() => import("./pages/HomePage"));
const TripsPage = lazy(() => import("./pages/TripsPage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const SharedTripPage = lazy(() => import("./pages/SharedTripPage"));
const ExplorePage = lazy(() => import("./pages/ExplorePage"));
const AssistantPage = lazy(() => import("./pages/AssistantPage"));

function AppRouter() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const screen = location.pathname.startsWith("/shared/") ? "shared" : location.pathname === "/login" ? "login" : location.pathname === "/trips" ? "trips" : location.pathname === "/explore" ? "explore" : location.pathname === "/assistant" ? "assistant" : "home";
  useEffect(() => { if (user && screen === "login") navigate("/trips", { replace: true }); }, [user, screen, navigate]);
  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-stone-500">Loading your account…</div>;
  const page = screen === "login" ? <AuthPage /> : screen === "trips" ? <TripsPage /> : screen === "explore" ? <ExplorePage /> : screen === "assistant" ? <AssistantPage /> : screen === "shared" ? <SharedTripPage /> : <HomePage />;
  return <div className="min-h-screen bg-white text-stone-900"><Navbar /><main><Suspense fallback={<div className="min-h-[40vh]" />}>{page}</Suspense></main><PageFooter /><Toast /></div>;
}

export default function App() {
  return <BrowserRouter><AuthProvider><AppRouter /></AuthProvider></BrowserRouter>;
}
