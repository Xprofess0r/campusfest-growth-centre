# Implementation status (updated 26 Nov 2026)

Legend: ✅ built and verified here · 🟡 built, **not verified here** (needs your credentials/browser) · ⛔ not built

| Phase | Scope | Status | Evidence |
|---|---|---|---|
| 0 Audit | Source audit, checkpoints, plan | ✅ | `docs/SOURCE_AUDIT.md` |
| 1 Foundation | Next.js 16 strict TS, env validation, Supabase auth (SSR + proxy), migrations, RLS, workspace bootstrap | ✅ SQL/RLS · 🟡 Supabase Auth flow | RLS isolation tests; `next build` OK |
| 2 Data | Exporter (IST, dedupe, FK checks, checksum), idempotent importer RPCs, engine, overlay | ✅ | T01–T11, T24, T26–T28 + SQL round-trip |
| 3 Analytics | Overview, campaigns, filters, targets, insights | ✅ logic · 🟡 rendered UI | engine tests; build OK; **not opened in a browser** |
| 4 Management | Plan CRUD (row-locked budget ceiling, optimistic versions, soft delete, audit), tasks, experiments, simulated entry | ✅ SQL · 🟡 UI/API over PostgREST | T14–T18 SQL tests incl. concurrency |
| 5 Forecast | Presets from engine, editable inputs, capacity/budget validation, scenarios | ✅ | T12, T13 |
| 6 Copilot | Gemini function-calling loop, 9 grounded tools, confirmation-gated task creation | ✅ orchestration/tools/confirm-flow · 🟡 **live Gemini** | T19–T23 with a test double; **no live model call made** |
| 7 QA / deploy | e2e, accessibility audit, deploy | ⛔ | not done; no deployment performed (not approved) |
| Slides | 3-slide strategy PDF | ⛔ | out of scope per approval |

## Test results (command: `TEST_DATABASE_URL=postgres://postgres@localhost:5433 npm test`)
- **72 passed, 0 failed**: 48 unit (engine 26, forecast 9, copilot 13 — Vitest) + 24 SQL integration against **local PostgreSQL 16.15 with a stubbed `auth` schema** (not a real Supabase project).
- `npx tsc --noEmit`: clean. `next build`: 24 routes + proxy, no errors. Unconfigured smoke test: API → explicit 503 with request ID, pages → configuration notice, security headers present.
- Bugs found and fixed by tests: importer NULL `event_id`/`fictional` (populate_recordset ignores defaults); three test-authoring errors (not product bugs).

## Not verified here (honest list)
1. supabase-js / PostgREST translation of the RPCs (composite-row returns, `PT4xx` error mapping) — verified only at SQL level.
2. Supabase Auth signup/login, cookie refresh in `proxy.ts`.
3. Live Gemini: model name, tool-call round trips, thought-signature handling, prompt-injection resistance of the *real* model (only the tool layer and prompt are tested).
4. Browser rendering, responsive layout, keyboard/screen-reader behaviour, WCAG contrast (markup follows labels/aria patterns but was not audited).
5. Acceptance T25 (end-to-end demo) and any deployment.

## Deviations from the kit
- No shadcn/ui: small hand-written Tailwind components (fewer moving parts). Tailwind 3.4 pinned.
- Package majors are newer than my prior knowledge (Next 16.4.6, Vitest 5, Zod 4, @google/genai 3.6.1); APIs were checked against the installed type definitions and docs, and the build passes.
- Source reads go through a name-free `SECURITY DEFINER` snapshot RPC (no service-role key at runtime; raw person tables are never exposed). The service-role key is used only by `scripts/import-source.ts`.
- In-memory per-instance rate limiting (not shared across serverless instances).
