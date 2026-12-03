# Showing Day Planner

Showing Day Planner helps Greater Toronto Area realtors choose weather-friendly windows for property showings. Pick Toronto, Brampton, Mississauga, Vaughan, Oakville or Milton to view seven Toronto calendar days of live Open-Meteo forecasts. Compare ranked days and time slots, save a showing, and see if its weather outlook has worsened since booking.

Open the [live Showing Day Planner](https://showing-day-planner-pi.vercel.app).

## Run locally

1. Use Node.js 24 and run `npm ci`.
2. Run [the SQL migration](supabase/migrations/001_initial_schema.sql) in a Supabase project's SQL Editor.
3. Copy `.env.example` to `.env.local` and set `SUPABASE_URL` and the server-only `SUPABASE_SECRET_KEY`. `SUPABASE_SERVICE_ROLE_KEY` is supported for a legacy key.
4. Run `npm run dev` and open [localhost](http://localhost:3000).

Next.js App Router, TypeScript, React, Tailwind CSS and Lucide power the dashboard. Route handlers validate requests with Zod, fetch weather from Open-Meteo, and use the Supabase JavaScript SDK for PostgreSQL storage.

## How recommendations work

Each unstarted two-hour slot between 10 a.m. and 6 p.m. starts at 100. Rain probability, uncomfortable temperatures, wind gusts and snowfall lower the score. Severe weather caps the score at 39. Scores of 80–100 are **Recommended**, 60–79 are **Use caution**, and 0–59 are **Avoid**. These thresholds reflect comfort, visibility and travel considerations. They are showing-suitability heuristics. Ties go to the earliest slot. For a saved showing, a fresh score dropping from at least 60 to below 60 triggers a deterioration warning. The server preserves the original booking snapshot.

Supabase caches valid forecasts for 60 minutes. The next request after expiry refreshes the forecast. If the provider fails, a valid cache entry up to 24 hours old can be shown with a stale label if it still covers the required times. The forecast uses Toronto calendar dates and IANA time zone conversion, including DST. In-flight requests for the same city share a refresh within each server process. [Open-Meteo Forecast API documentation](https://open-meteo.com/en/docs)

## Verify the project

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npx playwright install chromium
npm run test:e2e
```

Use `npm test` for a regular Vitest run. Browser smoke tests use mocked application responses. See the [deployment guide](docs/DEPLOYMENT.md) for the separate hosted suite and the [demo checklist](docs/DEMO_CHECKLIST.md) for failure demonstrations and an interview guide.

Forecasts represent a city, and actual weather at an address can differ. Forecasts become more uncertain farther out. Refresh is demand-driven. The shared demo's showing endpoints are public and intended for fictional data. Database RLS restricts direct access by public roles, and the server endpoints expose the shared demo list. Codex assisted with implementation and verification. An early timestamp design assumed the provider would change its UTC offset across DST within a response. The implementation now requests epoch timestamps and converts each instant using Toronto's IANA rules. [AI use and development log](docs/AI_USAGE.md)

## Assessment submission

Supply your full name, email address, verified public Vercel URL and camera-on walkthrough link when submitting. Grant the evaluator access to the private GitHub repository. [GitHub repository](https://github.com/nitin16112004/showing-day-planner) · [Deployment and submission guide](docs/DEPLOYMENT.md)
