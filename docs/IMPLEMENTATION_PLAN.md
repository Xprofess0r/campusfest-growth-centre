# Phased implementation
Phase 0 — Audit: read source and brief, calculate independent checkpoints, document duplicate counts, anomalies, source target versions, attribution, and date handling. Propose structure and get approval. No code until plan approved.
Phase 1 — Foundation: initialize repo, strict TS, lint/test tooling, responsive shell, env validation, Supabase auth/workspace and migrations. Gate: build and auth isolation tests.
Phase 2 — Data: importer, immutable source, idempotency, snapshot KPI engine, demo workspace overlay. Gate: exact baseline and early-date tests, no leakage, duplicate and credit tests.
Phase 3 — Analytics: overview, campaign table/details, filters, targets, spend and alerts. Gate: UI matches engine; source goals and forecasts separate.
Phase 4 — Management: campaign plan CRUD, budget transaction, tasks, experiments, simulated observations. Gate: refresh persistence, validation, workspace isolation, actual vs planned separation.
Phase 5 — Forecast: presets, editable inputs, saved scenarios, capacity and cost warnings. Gate: forecast tests, no mutation of historical actuals.
Phase 6 — Copilot: Gemini server route, typed read tools, evidence, follow-ups, task proposal confirmation, idempotency, missing-data handling. Gate: live model smoke test with configured key, tool unit tests and adversarial tests. If key unavailable mark blocked.
Phase 7 — QA/deploy: unit/integration/e2e, responsive/accessibility review, build, seed demo, README, user-approved deployment, verify public demo access. No claim of deployment without URL and verification. Provide exact commands and known limitations.

At each phase update IMPLEMENTATION_STATUS.md with files changed, commands, actual outcomes, blockers and next step. Use git commits per phase if authorized. Avoid adding optional features before P0 passes. User must approve paid services and deployment. If time limited prioritize phases 0–4 and 6 before extras; minimal forecast is required by brief.
