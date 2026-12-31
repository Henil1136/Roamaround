import { useState, useEffect } from "react";

let _show = null;
export const toast = (msg, type = "success") => _show?.({ msg, type });

export default function Toast() {
  const [item, setItem] = useState(null);
  useEffect(() => {_show = setItem;return () => {_show = null;};}, []);
  useEffect(() => {
    if (!item) return;
    const t = setTimeout(() => setItem(null), 3000);
    return () => clearTimeout(t);
  }, [item]);
  if (!item) return null;
  const tone = item.type === "error" ? "bg-red-700" : item.type === "warning" ? "bg-amber-700" : "bg-emerald-700";
  return (
    <div role="status" className={`fixed bottom-4 right-4 z-[500] max-w-[calc(100vw-2rem)] break-words px-5 py-3 text-sm font-medium text-white shadow-lg sm:bottom-7 sm:right-7 ${tone}`}>{item.msg}</div>);

}
