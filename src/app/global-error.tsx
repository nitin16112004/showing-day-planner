"use client";

import "./globals.css";

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en-CA">
      <body>
        <main className="crash-page">
          <h1>Showing Day Planner is unavailable</h1>
          <p>Try loading the planner again.</p>
          <button type="button" className="button button-primary" onClick={reset}>Retry</button>
        </main>
      </body>
    </html>
  );
}
