import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { assistantAPI } from "../services/api";

const prompts = [
  "What should I plan for the weather in Kyoto next week?",
  "Find relaxed cafés and cultural places in Lisbon that fit my interests.",
  "Look at my trip and tell me where the schedule is too tight.",
  "What practical issues should I check before visiting Mumbai?",
];

export default function AssistantPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  const send = async (text = draft) => {
    const message = text.trim();
    if (!message || sending) return;
    const history = messages.slice(-8).map(({ role, content }) => ({ role, content }));
    const nextMessages = [...messages, { role: "user", content: message }];
    setMessages(nextMessages); setDraft(""); setSending(true); setError("");
    try {
      const result = await assistantAPI.chat(message, history);
      setMessages((current) => [...current, { role: "assistant", content: result.answer, sources: result.sources || [] }]);
      requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
    } catch (err) { setError(err.message || "The assistant could not answer right now."); }
    finally { setSending(false); }
  };

  if (!user) return <section className="mx-auto max-w-3xl px-6 py-32 text-center"><p className="mb-3 text-xs uppercase tracking-[.18em] text-stone-500">RoamAround AI planner</p><h1 className="font-serif text-4xl">Plan with current information.</h1><p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-stone-600">Sign in to get help with weather, real places, and your own trip plans.</p><Link to="/login" className="mt-7 inline-block border border-stone-900 bg-stone-900 px-4 py-2.5 text-sm text-white">Sign in</Link></section>;

  return <section className="page-frame mx-auto max-w-5xl px-5 pb-20 pt-28 sm:px-8">
    <header className="travel-page-header line-panel mb-7 border"><p className="page-kicker mb-2 text-xs uppercase tracking-[.18em] text-stone-500">RoamAround / AI planner</p><h1 className="font-serif text-4xl tracking-tight">Ask before you go.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-stone-600">Get grounded help with current places, weather, and your saved trips. RoamAround suggests and explains; you decide what goes into your plan.</p></header>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
      <div className="line-panel flex min-h-[62vh] flex-col border">
        <div className="flex-1 space-y-5 p-4 sm:p-6">{messages.length === 0 && <div className="mx-auto max-w-xl py-8 text-center"><p className="text-xs uppercase tracking-[.16em] text-stone-500">Travel assistant</p><h2 className="mt-3 font-serif text-2xl">Start with a real question.</h2><p className="mt-2 text-sm leading-6 text-stone-600">It can search places, check a forecast up to 16 days out, and read your own itinerary when you ask.</p><div className="mt-6 grid gap-2 text-left">{prompts.map((prompt) => <button key={prompt} onClick={() => send(prompt)} className="border border-stone-200 px-3 py-3 text-sm text-stone-700 hover:border-stone-500">{prompt}</button>)}</div></div>}
          {messages.map((message, index) => <article key={`${message.role}-${index}`} className={`max-w-[90%] ${message.role === "user" ? "ml-auto" : "mr-auto"}`}><p className="mb-1 text-[10px] uppercase tracking-wide text-stone-400">{message.role === "user" ? "You" : "RoamAround assistant"}</p><div className={`whitespace-pre-wrap border px-4 py-3 text-sm leading-6 ${message.role === "user" ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white text-stone-800"}`}>{message.content}</div>{message.sources?.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{message.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="border border-stone-200 px-2 py-1 text-[11px] text-stone-600 underline underline-offset-2">{source.title} ↗</a>)}</div>}</article>)}
          {sending && <p role="status" className="text-xs text-stone-500">Checking live information…</p>}{error && <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}<div ref={bottomRef}/>
        </div>
        <form onSubmit={(event) => { event.preventDefault(); send(); }} className="border-t border-stone-200 p-3 sm:p-4"><div className="flex items-end gap-2"><textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); } }} maxLength={2000} rows={2} aria-label="Ask the travel assistant" placeholder="Ask about a destination, weather, or your itinerary…" className="min-h-11 flex-1 resize-y border border-stone-300 px-3 py-2.5 text-sm outline-none focus:border-stone-900"/><button disabled={sending || !draft.trim()} className="border border-stone-900 bg-stone-900 px-4 py-2.5 text-sm text-white disabled:opacity-50">{sending ? "Thinking…" : "Ask"}</button></div><p className="mt-2 text-[10px] text-stone-400">Answers may be incomplete. Check cited sources for current travel advisories and provider listings.</p></form>
      </div>
      <aside className="line-panel h-fit border p-4"><p className="text-xs uppercase tracking-[.16em] text-stone-500">Your profile</p><h2 className="mt-2 font-serif text-xl">Personalized to your interests</h2>{user.interests?.length ? <div className="mt-3 flex flex-wrap gap-1.5">{user.interests.map((interest) => <span key={interest} className="border border-stone-200 px-2 py-1 text-[11px] capitalize">{interest.replaceAll("-", " ")}</span>)}</div> : <p className="mt-3 text-xs leading-5 text-stone-600">Choose interests in Explore to make place suggestions more relevant.</p>}<Link to="/explore" className="mt-4 inline-block border-b border-stone-900 pb-1 text-xs">Update interests in Explore ↗</Link><p className="mt-5 border-t border-stone-200 pt-4 text-xs leading-5 text-stone-500">Weather forecasts are available for the next 16 days. Longer-range weather is uncertain; the assistant should label seasonal context separately.</p><p className="mt-3 text-[10px] text-stone-400">Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a>.</p></aside>
    </div>
  </section>;
}
