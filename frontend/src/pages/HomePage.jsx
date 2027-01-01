import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const steps = [
  ["01", "Choose your direction", "Start with a destination, dates, and a budget that feels right."],
  ["02", "Find your kind of place", "Explore current places and save the ones you want to remember."],
  ["03", "Shape the days", "Put your picks in order, add timing, and keep your trip details together."],
];

function RouteArtwork() {
  return <div className="route-art relative min-h-[390px] overflow-hidden border border-[#d8ddd2] p-5 sm:min-h-[450px] sm:p-7" aria-label="Abstract map illustration with a route and three stops">
    <div className="route-art__map" aria-hidden="true" />
    <div className="relative z-10 flex items-start justify-between gap-3"><div><p className="line-label">A little room to wander</p><p className="mt-1 font-serif text-xl text-stone-900 sm:text-2xl">Make the days your own.</p></div><span className="grid size-10 shrink-0 place-items-center rounded-full border border-[#c6cec0] bg-white/80 text-[#526653]" aria-hidden="true">↗</span></div>
    <svg className="route-art__path" viewBox="0 0 420 300" fill="none" aria-hidden="true"><path d="M52 235C103 228 102 181 157 183C211 185 213 115 270 128C321 139 323 75 372 66" stroke="#647966" strokeWidth="2.5" strokeDasharray="5 7" strokeLinecap="round"/><circle cx="52" cy="235" r="8" fill="#fff" stroke="#526653" strokeWidth="3"/><circle cx="157" cy="183" r="8" fill="#fff" stroke="#526653" strokeWidth="3"/><circle cx="270" cy="128" r="8" fill="#fff" stroke="#526653" strokeWidth="3"/><circle cx="372" cy="66" r="8" fill="#d7865a" stroke="#fff" strokeWidth="3"/></svg>
    <div className="absolute bottom-5 left-5 right-5 z-10 grid grid-cols-3 gap-2 sm:bottom-7 sm:left-7 sm:right-7"><div className="route-note"><span>01</span><strong>Find</strong></div><div className="route-note"><span>02</span><strong>Save</strong></div><div className="route-note"><span>03</span><strong>Go</strong></div></div>
  </div>;
}

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  return <>
    <section className="home-hero mx-auto grid min-h-[650px] max-w-6xl items-center gap-10 px-5 pb-16 pt-28 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-12">
      <div className="relative z-10 py-8"><p className="page-kicker mb-5 text-xs uppercase tracking-[.2em] text-[#647966]">A clear place for your travel plans</p><h1 className="max-w-3xl font-serif text-5xl leading-[1.08] tracking-tight text-stone-950 sm:text-7xl">Go somewhere.<br/><span className="text-[#647966]">Make it yours.</span></h1><p className="mt-7 max-w-xl text-base leading-7 text-stone-600">Find places from live listings, collect the ones that feel right, and shape them into a trip you can actually follow.</p><div className="mt-8 flex flex-wrap gap-3"><button onClick={() => navigate(user ? "/trips" : "/login")} className="travel-primary px-5 py-3 text-sm font-medium text-white">{user ? "Open my trips" : "Start a trip"}<span className="ml-3" aria-hidden="true">↗</span></button>{user && <button onClick={() => navigate("/explore")} className="travel-secondary px-5 py-3 text-sm font-medium">Explore places</button>}</div><p className="mt-5 flex items-center gap-2 text-xs text-stone-500"><span className="size-1.5 rounded-full bg-[#789078]"/>Real places. Your plan. One workspace.</p></div>
      <RouteArtwork />
    </section>
    <section className="travel-band border-y border-[#e0e4dc]"><div className="mx-auto grid max-w-6xl gap-0 px-5 sm:grid-cols-3 sm:px-8">{steps.map(([number, title, description]) => <article key={number} className="travel-step"><p className="travel-step__number">{number}</p><h2 className="mt-4 font-serif text-2xl text-stone-950">{title}</h2><p className="mt-3 text-sm leading-6 text-stone-600">{description}</p></article>)}</div></section>
    <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8"><div className="flex flex-wrap items-end justify-between gap-6"><div><p className="page-kicker mb-3 text-xs uppercase tracking-[.18em] text-[#647966]">Find, organize, follow through</p><h2 className="max-w-2xl font-serif text-3xl leading-tight text-stone-950 sm:text-4xl">From the first idea to the day out.</h2></div><button onClick={() => navigate(user ? "/trips" : "/login")} className="travel-link pb-1 text-sm font-medium">Build your plan <span aria-hidden="true">↗</span></button></div><div className="mt-8 grid gap-4 md:grid-cols-3">{[["Explore", "Search places, read community feedback, and keep a shortlist."], ["Arrange", "Group saved places by destination and put visits in your own order."], ["Get ready", "Keep your links, notes, cost estimates, and checklist close at hand."]].map(([title, copy], index) => <article key={title} className="line-card travel-feature border p-5"><span className="travel-feature__index">0{index + 1}</span><h3 className="mt-4 font-serif text-xl">{title}</h3><p className="mt-2 text-sm leading-6 text-stone-600">{copy}</p></article>)}</div></section>
  </>;
}
