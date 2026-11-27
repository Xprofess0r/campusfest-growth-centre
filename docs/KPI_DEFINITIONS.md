# KPI contract
All calculations accept workspace, mode, asOfDate and optional campaign. IST date cutoff exclusive next midnight; timestamp < cutoff. Daily activity_date <= selected date. Date range 2025-01-15 to 2025-04-20 for source. Filter before joins; no future leakage. Dedup by stable ID, exact duplicates ignored; conflicting duplicates quarantined. Use latest eligible target version and latest status per registration_id (effective_at; flag conflicting ties). IDs not names.

Let E = distinct external people first_seen before cutoff; U = E with first_touch_source=campaign; R = E with eligible registration; V = E with eligible admitted AND verified check-in; registered visitors = V∩R; walk-ins = V\R (label unregistered verified; source walk-in type may be shown separately). Campaign filter uses People.first_campaign_id consistently across all person sets; spend uses campaign_id. Registration recorded source and check-in context are alternative attribution, not mixed into first-touch counts. Validate registration/check-in chronology; flag inconsistent records. All identified KPI = |E|, funnel audience = |U|. Funnel registration numerator = |R∩U|, attendance numerator = |V∩R∩U|. Global show-up = |V∩R|/|R|. Global verified attendance = |V|. At baseline all registrations are campaign attributed. For changed data preserve distinctions.

| Metric | Formula |
|---|---|
| Registration CVR | campaign registered / campaign identified |
| Show-up | registered verified / registered |
| No-show | 1 − show-up, final only after event closes |
| Spend | sum dedup daily marketing_spend_inr, include negative credits |
| Cost per registration | spend / distinct registered |
| Cost per attendee | spend / distinct verified attendees (global includes walk-ins; channel excludes unattributed) |
| Budget usage | posted spend / latest approved budget |
| Remaining | approved budget − posted spend |
| Target attainment | actual / eligible source goal; planned goals separate |
| CTR | summed clicks / summed impressions; anonymous event metric |
| Registration status | latest eligible full-state per registration; counts by registration ID, label separately from unique people |
| Cancellation rate | latest cancelled registrations / eligible registrations, specify cohort |
| Engagement | distinct people per event_type or dedup event counts, label which; overlapping cohorts |
| Rescue eligible | distinct identified registration_start people without eligible registration, exclude opted_out; actual consent must be separately established |
| Experiment lift | treatment rate − control rate (pp); relative lift = difference / control rate |
| Incremental attendees | treatment attendees − treatment N × control attendee rate, comparable groups only |
| Incremental CPA | incremental spend / positive incremental attendees; undefined otherwise |

Null denominator => null/N/A, never infinity or zero by default. Before event close show observed check-ins to date but label show-up provisional and no-show unavailable. Pre-event CPA attendee not meaningful if no attendees. Keep full precision, round display only; INR Indian formatting. Do not average campaign rates; aggregate numerators/denominators. Reach summed across dates is not unique people. Engagement events not proof of causality. Forecast separately: round(U*R*S+W), show inputs and assumptions; rates 0–100%, nonnegative integer counts, budget limit, capacity warning. No silent clamping. Source targets versioned; plan targets editable only in workspace.
