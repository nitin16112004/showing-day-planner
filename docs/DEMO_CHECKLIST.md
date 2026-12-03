# Demo and interview checklist

## Failure demonstrations

- In browser DevTools, enable Network request blocking and add a pattern such as `*/api/weather?*`. Block the pattern and reload, or select another city. Show the forecast error and Retry button. Remove the pattern and press **Retry** to recover. This exercises the browser-to-application connection.
- Open-Meteo requests originate from the application server. Run `npm test` and demonstrate the mocked provider timeout, malformed response, HTTP error and stale-cache fallback tests to exercise that path. Browser blocking of the provider's hostname affects browser requests only. Production exposes no failure switch.
- For hosted verification, open the public Vercel URL signed out, select all six cities, confirm seven dates and a last update, then save a fictional address and agent. Reload and confirm the row persists. Use the mocked status tests to demonstrate deterioration without waiting for actual weather changes.

## A seven-minute walkthrough

| Time | What to show |
| --- | --- |
| 0:00–0:30 | Introduce yourself and name the realtor's planning problem. Keep the camera on throughout. |
| 0:30–2:10 | Pick a GTA city, compare the best slot with another day, save a fictional showing, reload, and show the booked/current forecast comparison. |
| 2:10–3:10 | Block the application weather request in DevTools, show the error and retry, then describe the server-side stale-cache test. |
| 3:10–4:45 | Trace the weather request through city validation, the 60-minute Supabase cache, provider validation, timezone conversion, scoring, and the dashboard. |
| 4:45–5:45 | Explain precipitation and wind thresholds, interval-end timestamps, the severe cap and the threshold for deterioration. |
| 5:45–6:30 | Discuss one measured AI mistake and show the correction or regression test. |
| 6:30–7:00 | Describe a next step, such as access controls for real client data or address-level forecasts. |

## Prepare for the technical interview

- Locate the centralized scoring rules in `src/lib/recommendation.ts`. Change a threshold and run the affected Vitest tests. Explain the exact boundary and score classification it changes.
- Trace a 10 a.m.–noon slot. Explain why the 11 a.m. and noon rain totals belong to that slot and what happens when a required hour is missing.
- Walk through a stale refresh, a repeated booking request, a Toronto date rollover, and an independent weather failure in one city when listing showings across cities.
- Explain the tradeoffs of the shared demo, server-side service key, database-backed booking limit, and per-process weather deduplication.

## Acceptance checks

- Six GTA cities and seven Toronto dates from Open-Meteo with source and update metadata.
- Ranked days and available slots with reasons, including a state for weeks with no favourable window.
- Supabase migration, 60-minute cache, stale fallback, immutable booking snapshot, and current weather comparison.
- Responsive keyboard-accessible dashboard with loading, empty, error, and stale states.
- Node.js 24, committed lockfile, local verification checks and GitHub Actions workflow.
- Live Supabase persistence, public Vercel deployment, repository access, and signed-out hosted smoke test.
- Candidate contact information, camera-on video, and submission links available to the evaluator.
