# Acceptance and regression tests
Use unit tests for deterministic engine, integration tests for database/API, Playwright or equivalent for UI. Expected historical figures are test fixtures only, never production constants.

| ID | Test | Expected |
|---|---|---|
| T01 | End 20 Apr historical | all external 3625, campaign 3500, registrations 2800, registered verified 1925, unregistered verified 125, total 2050, spend 274000 |
| T02 | Source targets 14 Mar vs 15 Mar | launch 3200/2800/1800/240000 vs revised 3600/3200/2200/300000 |
| T03 | Historical conversion | 80%, 68.75%, 31.25% final; CPA 133.6585..., registration CPA 97.8571... |
| T04 | Campaign comparison | C03 CPA 337.142857, C05 69.090909, all seven rows per strategy table |
| T05 | Duplicate same activity/history/checkin ID | identical import copy ignored; conflicting ID quarantined |
| T06 | Same person multiple verified admissions | count once; same name different IDs count separately |
| T07 | denied/pending/unverified/internal/staff/test | excluded from verified external attendance |
| T08 | Date before event | no future check-ins; no final no-show rate; target version correct |
| T09 | Cancel then reconfirm | latest eligible state only; unique registration person count unchanged |
| T10 | Negative posted credit | spend decreases; planned budget unchanged |
| T11 | Zero denominator | N/A, no NaN/Infinity |
| T12 | Forecast presets | 2050, 2220, 2446; 2800 regs ×75% +125=2225 |
| T13 | Capacity unknown/exceeded | warning; no unsupported feasibility claim |
| T14 | Edit planned budget | plan total updates, historical spend unchanged, persists refresh |
| T15 | Add demo spend 1000 to C03 | demo spend 275000, C03 60000/175=342.86, source unchanged |
| T16 | Add new external verified walk-in in demo | total 2051, unregistered 126, source unchanged; duplicate attempt no extra count |
| T17 | Over-budget or negative plan | rejected transactionally; no partial write |
| T18 | Task CRUD | create/update/status persists; unauthorized workspace blocked |
| T19 | AI current data | compare before/after T15; answer changes and cites mode/date |
| T20 | AI unsupported creative question | missing data acknowledged, no invented answer |
| T21 | AI task proposal reject/confirm twice | reject no task; confirm exactly one task; retry idempotent |
| T22 | Prompt injection in campaign label | treated as data; no secret disclosure or unauthorized action |
| T23 | Missing Gemini key/network error | explicit error; no canned answer |
| T24 | Re-import same workbook | no duplicate records or metric drift |
| T25 | Mobile/keyboard | navigation, filters, task forms and confirmation usable |
| T26 | Opted-out lead | excluded from rescue eligibility; consent unknown clearly flagged |
| T27 | Anonymous reach | never labeled unique audience; distinct people derived from People |
| T28 | Historical cutoff IST midnight | record exactly at next midnight excluded; prior instant included |

Add independent fixture for date snapshots and status ties; compute expected counts from source audit rather than guessing. Test RLS using two users, concurrent budget edits, expired proposals and invalid inputs. Record actual pass/fail and evidence in README. Live Gemini tests require credentials; mocked tool tests alone do not establish live functionality.
