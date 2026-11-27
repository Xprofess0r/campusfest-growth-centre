# Source audit (Phase 0)

Workbook SHA-256 `d63f3e013e9a823e28ab0a0587703b2ed4344e443ade185606c2ce3427203469`. Re-derived independently (pandas) and by the TypeScript importer; both agree.

## Row counts
| Table | Raw | After stable-ID dedup | Exact dups |
|---|---:|---:|---:|
| Campaigns / Event / Targets | 7 / 1 / 2 | same | 0 |
| Daily Marketing | 483 | 481 | 2 (both zero-spend, so spend unaffected; impressions/clicks would double-count) |
| People | 3,685 | 3,685 | 0 (3,625 external, 40 internal, 10 staff, 10 test) |
| Interest and Engagement | 11,650 | 11,650 | 0 |
| Registrations | 2,840 | 2,840 | 0 (2,800 external + 40 internal) |
| Registration History | 5,911 | 5,907 | 4 |
| Check-ins | 3,390 | 3,370 | 20 |

Conflicting duplicates: 0 (quarantine path exercised only by synthetic tests). FK orphans: 0. Chronology anomalies: 0. Status ties: 0 (synthetic tests only).

## Verified checkpoints (all reproduced exactly)
End of 20 Apr: identified 3,625 / campaign 3,500 / registered 2,800 / registered-verified 1,925 / unregistered-verified 125 / verified 2,050 / spend ₹274,000; registration 80%, show-up 68.75%, no-show 31.25%, cost per attendee ₹133.6585, cost per registration ₹97.8571. All seven campaign rows match the strategy table. Forecast: 2,050 / 2,220 / 2,446 / 2,225; parity 2,245; decomposition 48 + 122.

| End of day | Identified | Registered | Verified | Spend | Target version |
|---|---:|---:|---:|---:|---|
| 19 Jan | 0 | 0 | 0 | 0 | launch |
| 20 Jan | 26 | 2 | 0 | 1,400 | launch |
| 14 Mar | 2,329 | 1,506 | 0 | 189,575 | launch (3200/2800/1800/₹240,000) |
| 15 Mar | 2,393 | 1,562 | 0 | 189,575 | revised (3600/3200/2200/₹300,000) |
| 11 Apr | 3,500 | 2,800 | 0 | 276,500 | revised |
| 12 Apr | 3,580 | 2,800 | 1,430 | 276,500 | revised |
| 13 Apr | 3,625 | 2,800 | 2,050 | 276,500 | revised |
| 20 Apr | 3,625 | 2,800 | 2,050 | 274,000 | revised |

## Findings not stated in the docs
1. Raw Registrations C06 = 290 rows incl. 40 internal people (external = 250); the 290 coincides with C06's identified count, a silent-error trap.
2. Spend peaks ₹280,500 (9 Apr); credits on 10/16/18 Apr (net −₹6,500) bring it to ₹274,000. Event-day posted spend is ₹276,500.
3. Records start 20 Jan though `history_start` is 15 Jan; daily marketing ends 18 Apr; C03 has 4 and C05 6 missing days inside their windows.
4. Workbook timestamps are naive; the Read me says +05:30. Interpreted as IST. 425 interactions fall in the 23:xx hour (UTC conversion trap). No record is exactly at midnight.
5. 80 external people have denied/pending check-ins; 20 were later verified-admitted.
6. 725 people have 2–3 admission events; 75 mix manual and scanner. All 125 walk-ins are manual.
7. Rescue-eligible pool (registration_start, no registration, not opted out): 175 on 14 Mar, 115 from 11 Apr. 229 people opted out (69 registered). Consent is not established.
8. A threaded comment on `Targets!A2` (not mentioned in the Read me) says the launch target "is small" and "previous year target". Treated as provenance metadata; no behaviour changed.

## Ambiguity resolved (confirmed by approval)
"Eligible registration": the documented 2,800 / 68.75% require counting any registration record regardless of latest status (183 cancelled, 88 waitlisted, 29 interested = 300 included). Confirmed-only would be 2,500 registered and 77.0% show-up (none of the 300 attended). Headline uses any-status; per-registration status counts and cancellation rate are shown separately.

## Strategy plausibility notes
- Show-Up Engine at 500/arm on a 68.75% baseline: minimum detectable lift ≈ 8.2 pp, above the proposed 5 pp threshold (underpowered). Shown in the Experiments page.
- Registration Rescue: ceiling ≈ 79 attendees if all 115 eligible leads registered and attended at the historical rate; the 20–50 hypothesis is aggressive. The 2026 pool is unknown.
