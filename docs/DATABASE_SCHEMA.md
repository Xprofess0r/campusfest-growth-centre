# Database schema and import contract
Read workbook Field guide for every column. Preserve all source fields, including display labels, with original workbook immutable. Suggested schema `source` read-only to app; `public` workspace data protected by RLS. Source IDs text; timestamps timestamptz (Excel naive values interpreted IST, never server local); activity_date date; spend integer INR; nullable empty IDs as NULL. Import in FK order, exact duplicates by stable ID ignored; conflicting same-ID rows quarantine and report. Record counts and checksum; fail on invalid required fields. Do not silently discard invalid rows. No raw data in public assets.

| Sheet (raw rows excluding header/blank) | Table | Primary key / relationships |
|---|---|---|
| Event (1) | source.event | singleton event_id, preserve event fields |
| Targets (2) | source.targets | effective_at, full target version |
| Campaigns (7) | source.campaigns | campaign_id; owner_id |
| Daily Marketing (483) | source.campaign_daily | activity_id; campaign_id FK |
| People (3685) | source.people | person_id; nullable first_campaign_id FK |
| Interest and Engagement (11650) | source.lead_interactions | interaction_id; person_id FK, campaign_id nullable |
| Registrations (2840) | source.registrations | registration_id; person_id FK, campaign_id nullable |
| Registration History (5911) | source.registration_history | history_id; registration_id FK, person_id FK |
| Check-ins (3390) | source.checkins | event_id; person_id FK, registration_id nullable FK |
Read me and Field guide metadata preserved as documentation. Derive owner dictionary from owner_id/name; validate consistency. Do not assume raw counts equal dedup counts. Validate FK relationships and timestamps; report anomalies. Index campaign/date, person/time, registration/effective_at, checkin person/time, interaction person/type/time.

## Workspace schema (proposed)
- workspaces(id uuid, name, owner_user_id, created_at, mode, data_version); memberships(workspace_id,user_id,role) unique pair.
- campaign_plans(id, workspace_id, source_campaign_id nullable, name, channel, target_audience, objective, owner, status, planned_budget_inr >=0, start_date, end_date, version, timestamps). Source campaign baseline references not edits.
- plan_targets(id, workspace_id, effective_at, audience_goal, registration_goal, attendee_goal, budget_inr, capacity nullable, version). Distinct from source targets.
- experiments(id, workspace_id, campaign_plan_id nullable, name, hypothesis, primary_metric, baseline nullable, threshold_value, threshold_unit, control_n, treatment_n, planned_budget, owner, start/end, status, decision, guardrails jsonb, timestamps). experiment_observations(id, experiment_id, observed_at, arm, eligible_n, outcomes_n, spend, metric, provenance). No invented actuals.
- tasks(id, workspace_id, campaign_plan_id nullable, experiment_id nullable, title, description, owner, priority, status, due_date, expected_outcome, created_by, timestamps, version). FK scope enforced.
- scenarios(id, workspace_id, name, audience, registration_rate, showup_rate, walkins, spend, capacity nullable, assumptions, timestamps).
- demo overlay: workspace-scoped copies or append-only overrides of normalized source entities, same field types and ID rules; seed from source once per workspace or query union with explicit overlay precedence. Edits to demo daily spend/check-ins never mutate source. Implement at least daily spend and verified check-in entry; support new external person and registration when needed, validate references. Tag all simulated records. Do not add campaign aggregate counters that double-count person-level data.
- action_proposals(id, workspace_id, user_id, type, validated_payload jsonb, status, expires_at, idempotency_key, executed_task_id nullable); audit_log(id, workspace_id, actor, entity, entity_id, action, before/after jsonb, created_at). Optional chat_threads/messages with workspace/user scope.

RLS on every workspace table; membership checks in server services and transactions. Source accessible through read-only authenticated analytics path. Unique keys scoped to workspace. Check enums/rates/counts/date ordering; allow negative posted ledger credits but not negative planned budgets. Budget sum checked transactionally with row lock; avoid double counting experiment allocations already included in campaign plans (link allocation or treat as reserved subset). Reset only own demo workspace after confirmation. Migrations and import scripts reproducible.
