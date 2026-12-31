import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { authAPI } from "../services/api";

const field = "mt-1 w-full border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-stone-900";
const action = "w-full border border-stone-900 bg-stone-900 px-4 py-3 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-60";

export default function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState("login");
  const [showReset, setShowReset] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [resetEmail, setResetEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!form.email.trim() || !form.password) return setError("Enter your email and password.");
    if (mode === "signup" && !form.name.trim()) return setError("Enter your name.");
    if (mode === "signup" && form.password !== form.confirm) return setError("The passwords do not match.");
    if (form.password.length < 6) return setError("Password must be at least 6 characters.");
    setLoading(true);
    try {
      if (mode === "login") await login(form.email.trim(), form.password);
      else await register(form.name.trim(), form.email.trim(), form.password);
      navigate("/trips");
    } catch (err) { setError(err.message || "Could not sign in. Try again."); }
    finally { setLoading(false); }
  };

  const sendReset = async (event) => {
    event.preventDefault();
    setNotice("");
    try {
      const result = await authAPI.forgotPassword({ email: resetEmail.trim() });
      setNotice(result.message || "If the account exists, reset instructions are on the way.");
    } catch (err) { setNotice(err.message || "Could not request a password reset."); }
  };

  return <main className="grid min-h-screen pt-[68px] lg:grid-cols-2">
    <section className="hidden border-r border-stone-200 px-12 py-16 lg:flex lg:flex-col lg:justify-between"><button onClick={() => navigate("/")} className="flex w-fit items-center gap-3"><span className="grid size-9 place-items-center border border-stone-300 font-serif font-bold">R</span><span className="font-serif text-xl font-semibold">RoamAround</span></button><div className="max-w-lg"><p className="text-xs uppercase tracking-[.18em] text-stone-500">Your trip workspace</p><h1 className="mt-5 font-serif text-5xl leading-tight">Keep your research and itinerary together.</h1><p className="mt-5 text-sm leading-6 text-stone-600">Look up current places in Maps, then save the ones you choose with their links, estimated costs and trip details.</p></div><p className="text-xs text-stone-500">Your trips are saved to your account.</p></section>
    <section className="mx-auto flex w-full max-w-md flex-col justify-center px-5 py-12 sm:px-8"><button onClick={() => navigate("/")} className="mb-10 w-fit font-serif text-lg font-semibold lg:hidden">RoamAround</button><p className="text-xs uppercase tracking-[.18em] text-stone-500">{showReset ? "Account access" : "Your trip workspace"}</p><h2 className="mt-3 font-serif text-3xl">{showReset ? "Reset your password" : mode === "login" ? "Sign in" : "Create your account"}</h2>
      {showReset ? <form onSubmit={sendReset} className="mt-7 space-y-4"><label className="block text-sm">Email address<input required type="email" autoComplete="email" className={field} value={resetEmail} onChange={(event) => setResetEmail(event.target.value)}/></label><button className={action}>Send reset instructions</button>{notice && <p role="status" className="border border-stone-200 p-3 text-sm text-stone-700">{notice}</p>}<button type="button" onClick={() => { setShowReset(false); setNotice(""); }} className="text-sm underline underline-offset-4">Back to sign in</button></form> : <>
        <div className="mt-6 flex border-b border-stone-200">{[["login", "Sign in"], ["signup", "Create account"]].map(([key, label]) => <button key={key} onClick={() => { setMode(key); setError(""); }} className={`border-b-2 px-4 py-3 text-sm ${mode === key ? "border-stone-900 text-stone-950" : "border-transparent text-stone-500"}`}>{label}</button>)}</div>
        <form onSubmit={submit} className="mt-6 space-y-4">{mode === "signup" && <label className="block text-sm">Name<input required autoComplete="name" className={field} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/></label>}<label className="block text-sm">Email address<input required type="email" autoComplete="email" className={field} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })}/></label><label className="block text-sm">Password<input required type="password" minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} className={field} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })}/></label>{mode === "signup" && <label className="block text-sm">Confirm password<input required type="password" minLength={6} autoComplete="new-password" className={field} value={form.confirm} onChange={(event) => setForm({ ...form, confirm: event.target.value })}/></label>}{error && <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}<button disabled={loading} className={action}>{loading ? "Working…" : mode === "login" ? "Sign in" : "Create account"}</button>{mode === "login" && <button type="button" onClick={() => { setShowReset(true); setNotice(""); }} className="text-sm text-stone-600 underline underline-offset-4">Forgot password?</button>}</form>
      </>}
    </section>
  </main>;
}
