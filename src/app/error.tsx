"use client";

import { CircleAlert } from "lucide-react";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="crash-page">
      <CircleAlert aria-hidden="true" size={28} />
      <h1>Something interrupted the planner</h1>
      <p>Try loading the planner again.</p>
      <button type="button" className="button button-primary" onClick={reset}>Retry</button>
    </main>
  );
}
