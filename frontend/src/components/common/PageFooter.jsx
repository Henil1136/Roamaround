import { useNavigate } from "react-router-dom";

export default function PageFooter() {
  const navigate = useNavigate();
  return <footer className="mt-16 border-t border-stone-300 bg-stone-50/50"><div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-7 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between sm:px-8"><p>© 2026 RoamAround · A workspace for your trip plans</p><p className="max-w-xl leading-5">Place details and estimates are entered by you. Check the source for current information and booking availability.</p><button onClick={() => navigate("/trips")} className="w-fit text-stone-800 underline underline-offset-4">My trips</button></div></footer>;
}
