import type { Mode, Ratio, SourceData, SrcCheckin, SrcHistory, SrcPerson, SrcRegistration } from './types';

const DAY = 86_400_000;
export const IST_OFFSET_MS = 330 * 60_000;

export function isValidDate(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}
/** Exclusive cutoff: next IST midnight after the selected date. Records qualify when ts < cutoff. */
export function cutoffMs(date: string): number {
  if (!isValidDate(date)) throw new Error(`Invalid date: ${date}`);
  return Date.parse(`${date}T00:00:00+05:30`) + DAY;
}
export const istDate = (ms: number): string => new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
const ts = (iso: string): number => { const t = Date.parse(iso); if (Number.isNaN(t)) throw new Error(`Unparseable timestamp: ${iso}`); return t; };

export function ratio(numerator: number, denominator: number): Ratio {
  return { value: denominator > 0 ? numerator / denominator : null, numerator, denominator };
}

export interface KpiParams { asOfDate: string; mode: Mode; campaignId?: string | null }
export type EventPhase = 'pre_event' | 'during_event' | 'closed';

export interface CampaignRow {
  campaignId: string; name: string; channel: string; ownerName: string;
  identified: number; registered: number; verified: number; spend: number;
  registrationCvr: Ratio; showUp: Ratio; costPerRegistration: Ratio; costPerAttendee: Ratio;
}
export interface SeriesPoint { date: string; hasSpendRecord: boolean; spend: number; cumulativeSpend: number; identified: number; registered: number; verified: number }
export interface Kpis {
  asOfDate: string; cutoffIso: string; mode: Mode; campaignId: string | null; phase: EventPhase;
  counts: { identifiedExternal: number; campaignIdentified: number; registeredExternal: number; registeredCampaign: number; verifiedExternal: number; registeredVerified: number; unregisteredVerified: number; verifiedCampaignRegistered: number };
  rates: { registrationCvr: Ratio; showUp: Ratio & { status: 'provisional' | 'final' | 'not_applicable' }; noShow: Ratio & { available: boolean } };
  spend: { posted: number; negativeCreditsInr: number; costPerRegistration: Ratio; costPerAttendee: Ratio };
  budget: { approved: number | null; remaining: number | null; usage: Ratio | null };
  targets: { version: string | null; effectiveAt: string | null; identified: number | null; registrations: number | null; visitors: number | null;
    attainment: { identified: Ratio | null; registrations: Ratio | null; visitors: Ratio | null } };
  statuses: { byRegistrationId: Record<string, number>; cancellationRate: Ratio; tiesFlagged: number };
  engagement: { eventType: string; distinctPeople: number; events: number }[];
  rescue: { eligiblePeople: number; optedOutExcluded: number; consentEstablished: false };
  anonymous: { impressions: number; clicks: number; ctr: Ratio; summedReportedReach: number; landingPageSessions: number; registrationStarts: number; note: string };
  campaigns: CampaignRow[];
  series: SeriesPoint[];
  provenance: { dataset: string; mode: Mode; historyStart: string; historyEnd: string; simulatedRecordsIncluded: number; attribution: string };
  warnings: string[];
}

interface Core {
  E: Set<string>; U: Set<string>; R: Set<string>; V: Set<string>; spend: number; negCredits: number;
  eligibleRegs: SrcRegistration[]; latest: Map<string, SrcHistory>; ties: number; simulated: number;
}

function core(d: SourceData, cutoff: number, asOf: string, campaignId: string | null): Core {
  const person = new Map<string, SrcPerson>();
  for (const p of d.people) person.set(p.person_id, p);
  const inScope = (p: SrcPerson | undefined): p is SrcPerson =>
    !!p && p.person_type === 'external' && (!campaignId || p.first_campaign_id === campaignId);
  let simulated = 0;
  const E = new Set<string>(), U = new Set<string>(), R = new Set<string>(), V = new Set<string>();
  for (const p of d.people) {
    if (!inScope(p) || ts(p.first_seen_at) >= cutoff) continue;
    E.add(p.person_id); if (p.first_touch_source === 'campaign') U.add(p.person_id); if (p.simulated) simulated++;
  }
  const eligibleRegs: SrcRegistration[] = [];
  for (const r of d.registrations) {
    if (ts(r.registered_at) >= cutoff || !inScope(person.get(r.person_id))) continue;
    eligibleRegs.push(r); R.add(r.person_id); if (r.simulated) simulated++;
  }
  const regIds = new Set(eligibleRegs.map((r) => r.registration_id));
  const latest = new Map<string, SrcHistory>(); let ties = 0;
  for (const h of d.history) {
    if (!regIds.has(h.registration_id) || ts(h.effective_at) >= cutoff) continue;
    const cur = latest.get(h.registration_id);
    if (!cur) { latest.set(h.registration_id, h); continue; }
    const a = ts(h.effective_at), b = ts(cur.effective_at);
    if (a > b) latest.set(h.registration_id, h);
    else if (a === b) { if (h.status !== cur.status) ties++; if (h.history_id > cur.history_id) latest.set(h.registration_id, h); }
  }
  for (const c of d.checkins as SrcCheckin[]) {
    if (ts(c.occurred_at) >= cutoff || c.result !== 'admitted' || c.verification !== 'verified') continue;
    if (!inScope(person.get(c.person_id))) continue;
    V.add(c.person_id); if (c.simulated) simulated++;
  }
  let spend = 0, negCredits = 0;
  for (const r of d.daily) {
    if (r.activity_date > asOf || (campaignId && r.campaign_id !== campaignId)) continue;
    spend += r.marketing_spend_inr; if (r.marketing_spend_inr < 0) negCredits += r.marketing_spend_inr; if (r.simulated) simulated++;
  }
  return { E, U, R, V, spend, negCredits, eligibleRegs, latest, ties, simulated };
}
const inter = (a: Set<string>, b: Set<string>) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n; };

export function computeKpis(d: SourceData, p: KpiParams): Kpis {
  const cutoff = cutoffMs(p.asOfDate); const cid = p.campaignId ?? null;
  if (cid && !d.campaigns.some((c) => c.campaign_id === cid)) throw new Error(`Unknown campaign: ${cid}`);
  const c = core(d, cutoff, p.asOfDate, cid);
  const eventStart = ts(d.event.event_starts_at), eventEnd = ts(d.event.event_ends_at);
  const phase: EventPhase = cutoff <= eventStart ? 'pre_event' : cutoff > eventEnd ? 'closed' : 'during_event';
  const warnings: string[] = [];

  const registeredCampaign = inter(c.R, c.U), registeredVerified = inter(c.V, c.R);
  const verifiedCampaignRegistered = inter(inter2(c.V, c.U), c.R);
  const unregisteredVerified = c.V.size - registeredVerified;
  const showBase = ratio(registeredVerified, c.R.size);
  const showStatus = phase === 'pre_event' ? 'not_applicable' : phase === 'closed' ? 'final' : 'provisional';
  const showUp = { ...(showStatus === 'not_applicable' ? { value: null, numerator: registeredVerified, denominator: c.R.size } : showBase), status: showStatus } as Ratio & { status: 'provisional' | 'final' | 'not_applicable' };
  const noShowAvail = phase === 'closed';
  const noShow = { ...(noShowAvail && showBase.value !== null ? { value: 1 - showBase.value, numerator: c.R.size - registeredVerified, denominator: c.R.size } : { value: null, numerator: c.R.size - registeredVerified, denominator: c.R.size }), available: noShowAvail };
  if (phase === 'during_event') warnings.push('Event is in progress: show-up is provisional and no-show is unavailable until the event closes.');
  if (phase === 'pre_event') warnings.push('Event has not started: no attendance exists yet; show-up, no-show and cost per attendee are not applicable.');
  if (unregisteredVerified > 0 && !cid) warnings.push(`${unregisteredVerified} verified external attendees have no registration (labelled "unregistered verified"; walk-ins).`);
  if (c.ties > 0) warnings.push(`${c.ties} registration status ties with conflicting values were flagged (deterministic tiebreak on history_id).`);
  if (c.simulated > 0) warnings.push(`${c.simulated} simulated demo-workspace records are included in these figures.`);
  if (cid) warnings.push('Campaign filter uses People.first_campaign_id (first-touch). Walk-ins and unattributed visitors are excluded; the approved budget and source targets are event-wide and not shown.');

  // Targets: latest version effective before the cutoff
  const tv = [...d.targets].filter((t) => ts(t.effective_at) < cutoff).sort((a, b) => ts(a.effective_at) - ts(b.effective_at)).at(-1) ?? null;
  const global = !cid;
  const approved = tv && global ? tv.marketing_budget_inr : null;
  const costPerAttendee = phase === 'pre_event' ? ratio(0, 0) : ratio(c.spend, c.V.size);
  const statusCounts: Record<string, number> = { interested: 0, confirmed: 0, cancelled: 0, waitlisted: 0 };
  for (const h of c.latest.values()) statusCounts[h.status] = (statusCounts[h.status] ?? 0) + 1;

  // Engagement (identified interactions only; external, in scope)
  const person = new Map(d.people.map((x) => [x.person_id, x] as const));
  const ppl = new Map<string, Set<string>>(), evs = new Map<string, number>(); const optedOut = new Set<string>(), starters = new Set<string>();
  for (const i of d.interactions) {
    if (ts(i.occurred_at) >= cutoff) continue; const pr = person.get(i.person_id);
    if (!pr || pr.person_type !== 'external' || (cid && pr.first_campaign_id !== cid)) continue;
    (ppl.get(i.event_type) ?? ppl.set(i.event_type, new Set()).get(i.event_type)!).add(i.person_id);
    evs.set(i.event_type, (evs.get(i.event_type) ?? 0) + 1);
    if (i.event_type === 'opted_out') optedOut.add(i.person_id);
    if (i.event_type === 'registration_start') starters.add(i.person_id);
  }
  const engagement = [...ppl.keys()].sort().map((t) => ({ eventType: t, distinctPeople: ppl.get(t)!.size, events: evs.get(t)! }));
  const incomplete = [...starters].filter((x) => !c.R.has(x));
  const rescueEligible = incomplete.filter((x) => !optedOut.has(x));

  // Anonymous (non-unique) campaign activity
  let imp = 0, clk = 0, reach = 0, sess = 0, starts = 0;
  for (const r of d.daily) { if (r.activity_date > p.asOfDate || (cid && r.campaign_id !== cid)) continue; imp += r.impressions; clk += r.clicks; reach += r.reported_reach; sess += r.landing_page_sessions; starts += r.registration_starts; }

  // Campaign rows (each with its own first-touch scope)
  const campaigns: CampaignRow[] = d.campaigns.map((cm) => {
    const k = core(d, cutoff, p.asOfDate, cm.campaign_id);
    const reg = inter(k.R, k.U), ver = k.V.size;
    return { campaignId: cm.campaign_id, name: cm.campaign_name, channel: cm.channel, ownerName: cm.owner_name, identified: k.U.size, registered: reg, verified: ver, spend: k.spend,
      registrationCvr: ratio(reg, k.U.size), showUp: ratio(inter(k.V, k.R), k.R.size), costPerRegistration: ratio(k.spend, k.R.size), costPerAttendee: phase === 'pre_event' ? ratio(0, 0) : ratio(k.spend, ver) };
  });

  // Daily series (IST dates), missing spend days explicit
  const firstDate = (m: Map<string, number>, id: string, t: number) => { const cur = m.get(id); if (cur === undefined || t < cur) m.set(id, t); };
  const idF = new Map<string, number>(), regF = new Map<string, number>(), verF = new Map<string, number>();
  for (const x of d.people) if (c.E.has(x.person_id)) firstDate(idF, x.person_id, ts(x.first_seen_at));
  for (const r of c.eligibleRegs) firstDate(regF, r.person_id, ts(r.registered_at));
  for (const k of d.checkins) if (c.V.has(k.person_id) && k.result === 'admitted' && k.verification === 'verified' && ts(k.occurred_at) < cutoff) firstDate(verF, k.person_id, ts(k.occurred_at));
  const bucket = (m: Map<string, number>) => { const o = new Map<string, number>(); for (const t of m.values()) { const dd = istDate(t); o.set(dd, (o.get(dd) ?? 0) + 1); } return o; };
  const bi = bucket(idF), br = bucket(regF), bv = bucket(verF);
  const spendBy = new Map<string, number>(); const hasRec = new Set<string>();
  for (const r of d.daily) { if (r.activity_date > p.asOfDate || (cid && r.campaign_id !== cid)) continue; spendBy.set(r.activity_date, (spendBy.get(r.activity_date) ?? 0) + r.marketing_spend_inr); hasRec.add(r.activity_date); }
  const series: SeriesPoint[] = []; let cs = 0, ci = 0, cr = 0, cv = 0;
  const start = d.event.history_start.slice(0, 10);
  for (let t = Date.parse(`${start}T00:00:00Z`); ; t += DAY) {
    const dd = new Date(t).toISOString().slice(0, 10); if (dd > p.asOfDate || dd > d.event.history_end.slice(0, 10)) break;
    const sp = spendBy.get(dd) ?? 0; cs += sp; ci += bi.get(dd) ?? 0; cr += br.get(dd) ?? 0; cv += bv.get(dd) ?? 0;
    series.push({ date: dd, hasSpendRecord: hasRec.has(dd), spend: sp, cumulativeSpend: cs, identified: ci, registered: cr, verified: cv });
  }

  return {
    asOfDate: p.asOfDate, cutoffIso: new Date(cutoff).toISOString(), mode: p.mode, campaignId: cid, phase,
    counts: { identifiedExternal: c.E.size, campaignIdentified: c.U.size, registeredExternal: c.R.size, registeredCampaign, verifiedExternal: c.V.size, registeredVerified, unregisteredVerified, verifiedCampaignRegistered },
    rates: { registrationCvr: ratio(registeredCampaign, c.U.size), showUp, noShow },
    spend: { posted: c.spend, negativeCreditsInr: c.negCredits, costPerRegistration: ratio(c.spend, c.R.size), costPerAttendee },
    budget: { approved, remaining: approved === null ? null : approved - c.spend, usage: approved === null ? null : ratio(c.spend, approved) },
    targets: { version: tv && global ? tv.target_version : null, effectiveAt: tv && global ? tv.effective_at : null,
      identified: tv && global ? tv.identified_external_people_goal : null, registrations: tv && global ? tv.registration_goal : null, visitors: tv && global ? tv.unique_external_visitors_goal : null,
      attainment: { identified: tv && global ? ratio(c.E.size, tv.identified_external_people_goal) : null, registrations: tv && global ? ratio(c.R.size, tv.registration_goal) : null, visitors: tv && global ? ratio(c.V.size, tv.unique_external_visitors_goal) : null } },
    statuses: { byRegistrationId: statusCounts, cancellationRate: ratio(statusCounts.cancelled ?? 0, c.eligibleRegs.length), tiesFlagged: c.ties },
    engagement,
    rescue: { eligiblePeople: rescueEligible.length, optedOutExcluded: incomplete.length - rescueEligible.length, consentEstablished: false },
    anonymous: { impressions: imp, clicks: clk, ctr: ratio(clk, imp), summedReportedReach: reach, landingPageSessions: sess, registrationStarts: starts, note: 'Anonymous event counts. Summed reach is NOT unique people.' },
    campaigns, series,
    provenance: { dataset: 'CampusFest 2025 (synthetic workbook)', mode: p.mode, historyStart: d.event.history_start.slice(0, 10), historyEnd: d.event.history_end.slice(0, 10), simulatedRecordsIncluded: c.simulated, attribution: 'First-touch (People.first_campaign_id); registration and check-in campaign IDs are alternative attribution and not mixed in.' },
    warnings,
  };
}
function inter2(a: Set<string>, b: Set<string>): Set<string> { const o = new Set<string>(); for (const x of a) if (b.has(x)) o.add(x); return o; }
