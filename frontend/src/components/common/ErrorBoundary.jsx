import { Component } from "react";

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) { return { error }; }

  componentDidCatch(error, info) { console.error("React error:", error, info); }

  render() {
    if (!this.state.error) return this.props.children;
    return <main className="grid min-h-screen place-items-center px-6 py-16 text-center"><div className="max-w-md"><p className="text-xs uppercase tracking-[.18em] text-stone-500">RoamAround</p><h1 className="mt-4 font-serif text-3xl">Something went wrong</h1><p className="mt-3 text-sm leading-6 text-stone-600">Refresh the page to try again.</p><button onClick={() => window.location.reload()} className="mt-6 border border-stone-900 bg-stone-900 px-4 py-3 text-sm text-white">Refresh page</button></div></main>;
  }
}
