# CampusFest Growth Center

Attendee-growth analytics, planning, forecasting and a grounded AI copilot for **CampusFest 2025** (Challenge A). Built on the synthetic workbook in `source/`. See `IMPLEMENTATION_STATUS.md` for exactly what is verified.

## Challenge and city
Challenge A: attendee growth. **Kolkata** is the proposed city (confirmed in the build approval but **not substantiated by market research**; no capacity figure exists in the source, so capacity is an input, blank by default). Audience: college students reached through campus partnerships, referrals, creators, paid and organic channels (`docs/GROWTH_STRATEGY.md`).

## Strategy
The exactly-three-slide strategy PDF is **not part of this build** (out of scope per approval). Baseline, base/stretch scenarios and the five proposed bets are encoded as data: Forecast presets (baseline computed from the engine; base 82%/73% and stretch 85%/78% are labelled *proposals*) and Experiments (five proposed pilots, no fabricated outcomes). See `docs/GROWTH_STRATEGY.md`.

## Data and calculations
- **Import** (`npm run export:source` → `npm run import:source`): reads the workbook with ExcelJS, interprets naive Excel times as **IST (+05:30)**, dedupes by stable ID (exact duplicates ignored; conflicting same-ID rows quarantined), fails on FK violations, records SHA-256 and row counts. Import is idempotent (re-run inserts 0 rows).
- **Snapshots**: "as of D" = records with timestamp < next IST midnight; the latest source target version effective before that instant applies (launch plan until 15 Mar 09:00, then revised).
- **Attribution**: first-touch (`People.first_campaign_id`). Registration/check-in campaign IDs are alternative attributions and are not mixed in.
- **KPIs** (one pure engine, `lib/metrics/engine.ts`, used by dashboard, forecast and copilot): registered = external people with any registration record before the cutoff; verified = external, admitted, verified (distinct people); show-up = verified-registered ÷ registered (provisional during the event, N/A before, final after); cost per attendee = spend ÷ verified; walk-ins = unregistered verified, shown separately. Zero denominators return N/A, never NaN.
- **Source vs simulated**: *Historical* mode is source only and read-only. *Demo* mode adds your workspace's simulated overlay (spend, walk-in check-ins), every such record tagged and counted in the UI. Source tables are never modified. Audit results: `docs/SOURCE_AUDIT.md`.

## Setup
**Prerequisites:** Node 22, npm 10, a Supabase project, a Gemini API key (for the copilot). Versions are pinned in `package.json`.
1. `npm install`
2. Supabase: run `supabase/migrations/0001_schema.sql` then `0002_functions.sql` (SQL editor or `supabase db push`).
3. `cp .env.example .env.local` and fill: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (importer only), `GEMINI_API_KEY`, `GEMINI_MODEL` (pick a current model name from Google AI Studio; no default is assumed).
4. `npm run export:source && npm run import:source`
5. In Supabase Auth, create a demo user (or disable email confirmation for sign-up). Each user gets a private seeded workspace on first sign-in.
6. `npm run dev` → http://localhost:3000. Deliver demo credentials out-of-band; none are in the repo. No deployment has been performed.

## Demo workflow
1. **Overview**: set mode *Historical*, date 20 Apr: 2,050 verified, 68.75% show-up, ₹133.66 per attendee; scrub to 11 Apr (no attendance, show-up N/A) and 14→15 Mar (target version switches).
2. **Campaign diagnosis**: Insights flag Creator Partnerships (C03) at ₹337 per attendee vs Student Referrals (C05) at ₹69; open **Campaigns** for the read-only metrics.
3. **AI follow-up**: Copilot → "Why is C03 expensive and what is its show-up?" (evidence chips show the tools used).
4. **Task proposal**: "Create a task to re-test creator spend" → a *Proposed task — not created yet* card appears.
5. **Confirmation**: Confirm → the task is created exactly once (retries/double-clicks are idempotent); Reject creates nothing.
6. **Persistent task**: Tasks page; refresh/sign out/in, it persists.
7. **Changed data**: Demo mode → Campaigns → add simulated spend (+₹1,000 on C03) and a walk-in; Overview shows ₹275,000 and 2,051/126, with a *Simulated* badge. Ask the copilot again: it now cites the new figures. Settings → Reset restores the baseline.
8. **Unsupported question**: "Which creative performed best?" → the copilot states creative-level data does not exist.

## Testing
`npm test` (runs the exporter first). SQL integration tests need a PostgreSQL 16: e.g. `docker run -d -p 5433:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16` and `TEST_DATABASE_URL=postgres://postgres@localhost:5433 npm test` (skipped, not failed, when unset). **Last run (26 Nov 2026): 72/72 passed**, `tsc` clean, `next build` clean. Covered: T01–T13, T14–T18, T19–T23 (copilot with a scripted test double), T24, T26–T28, RLS isolation, concurrent budget edits, idempotent confirmation. **Not run:** live Gemini, real Supabase/PostgREST/Auth, browser/e2e/accessibility, T25, deployment. See `IMPLEMENTATION_STATUS.md`.

## Limitations
Unknown venue capacity; historical data cannot prove causal incrementality; forecast rates are scenario assumptions; summed anonymous reach overlaps and is not unique people; no creative-level attribution; consent is not established (rescue pool excludes opt-outs only); no real messaging integration; proposed experiment samples are underpowered for the proposed thresholds (shown in-app). Implementation-specific: demo overlay supports spend and walk-in check-ins only (no simulated registrations); per-instance rate limiting; source snapshot (~24k rows) is cached in memory per server instance for 10 minutes; AI quality/latency depends on the configured Gemini model and quota.
