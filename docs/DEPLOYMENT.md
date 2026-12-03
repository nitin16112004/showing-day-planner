# Deploy and verify Showing Day Planner

## Supabase

1. Create or select a Supabase project suitable for publicly visible fictional assessment data. Wait for it to finish provisioning.
2. Open **SQL Editor → New query**, paste the entire [initial migration](../supabase/migrations/001_initial_schema.sql), and run it once. Check that `weather_cache` and `showings` appear in the public schema.
3. Copy the Project URL from **Connect** or the Data API settings and a secret key from **Project Settings → API Keys**. Use the values in `.env.local` for local work and in Vercel's Production environment variables for deployment. `SUPABASE_SERVICE_ROLE_KEY` accepts the legacy elevated JWT when a secret key is unavailable. Prefer a dedicated project and keep credentials in environment settings. [Supabase API key guide](https://supabase.com/docs/guides/getting-started/api-keys)
4. With `npm run dev` running, load a forecast and verify a cache row for the selected city. Save a fictional showing, reload the page, and confirm that the row and its booking snapshot persist.

The showing list and create endpoint are public. The migration enables RLS and revokes public-role access to both tables. The privileged SDK exists in server modules only. The create route bounds request size and the shared demo has a database-backed booking ceiling. UUIDs make retries of the same submission idempotent. Lists are bounded. Forecast refresh deduplication is per process, so separate serverless instances can refresh the same city concurrently.

## GitHub and Vercel

1. Create an empty `showing-day-planner` repository in your GitHub account. Use a public repository or grant the evaluator access to a private one. Keep the assessment PDF and `.env.local` outside tracked files.
2. Add the new repository as `origin`, if one is absent, and push the existing `main` history. Use the URL shown by GitHub for your new repository.

   ```bash
   git remote add origin https://github.com/YOUR-ACCOUNT/showing-day-planner.git
   git push -u origin main
   ```

3. In Vercel, use **Add New → Project**, import the GitHub repository, and keep the **Next.js** preset and repository root. Select Node.js **24.x** if the project offers a version picker. Use `npm run build`. The project uses Next.js's Webpack build path for compatibility with the local Windows runner. [Vercel project import](https://vercel.com/docs/projects) · [Supported Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
4. Add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` to the **Production** environment before deploying. If you add or edit them after a deployment, redeploy. [Vercel environment variables](https://vercel.com/docs/environment-variables)
5. Deploy, copy the Production domain, and open it in a signed-out private browser. Confirm that the evaluator can open the production URL and access forecasts and saved showings without a Vercel login prompt. Keep the app and database available for at least one week after submission.

## Hosted smoke tests

The hosted suite makes real requests to the specified deployment and is independent of the mocked browser suite. The default run reads all six forecasts and the saved list. PowerShell example below.

```powershell
$env:HOSTED_APP_URL = 'https://YOUR-PRODUCTION-DOMAIN.vercel.app'
npm run test:hosted
```

Set `HOSTED_TEST_WRITE=1` to also save and reload a clearly fictional showing. This leaves a row in the shared database. On Unix shells, use `export HOSTED_APP_URL=…` and `export HOSTED_TEST_WRITE=1`. Use `PLAYWRIGHT_CHANNEL=msedge` or `chrome` for an installed system browser, or install the bundled browser with `npx playwright install chromium`.

For submission, add the candidate's full name and contact email, GitHub repository URL, verified production URL, and a 5–10 minute camera-on video link to the README. Open the links signed out to confirm reviewer access. Use the recipient and subject specified in the assessment brief.
