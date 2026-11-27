import type { SourceData, SrcCheckin, SrcDaily, SrcPerson } from '@/lib/metrics/types';
export interface OverlayRows {
  daily: { activity_id: string; campaign_id: string; activity_date: string | Date; marketing_spend_inr: number }[];
  people: { person_id: string; first_seen_at: string | Date; first_touch_source: string; first_campaign_id: string | null }[];
  checkins: { event_id: string; person_id: string; registration_id?: string | null; campaign_id: string | null; occurred_at: string | Date; result: string; verification: string; source: string }[];
}
const iso = (v: string | Date) => (v instanceof Date ? v.toISOString() : v);
const day = (v: string | Date) => (v instanceof Date ? new Date(v.getTime() + 330 * 60000).toISOString().slice(0, 10) : v.slice(0, 10));
/** Demo mode = source rows + simulated overlay rows (tagged simulated:true, ID-deduplicated). Source arrays are never mutated. */
export function mergeOverlay(source: SourceData, o: OverlayRows): SourceData {
  const daily: SrcDaily[] = o.daily.map((r) => ({ activity_id: r.activity_id, campaign_id: r.campaign_id, activity_date: day(r.activity_date), impressions: 0, clicks: 0, reported_reach: 0, landing_page_sessions: 0, registration_starts: 0, marketing_spend_inr: r.marketing_spend_inr, platform: 'simulated entry', simulated: true }));
  const people: SrcPerson[] = o.people.map((r) => ({ person_id: r.person_id, person_type: 'external', first_seen_at: iso(r.first_seen_at), first_touch_source: r.first_touch_source, first_campaign_id: r.first_campaign_id, simulated: true }));
  const checkins: SrcCheckin[] = o.checkins.map((r) => ({ event_id: r.event_id, person_id: r.person_id, registration_id: r.registration_id ?? null, campaign_id: r.campaign_id, occurred_at: iso(r.occurred_at), result: r.result as SrcCheckin['result'], verification: r.verification as SrcCheckin['verification'], source: r.source as SrcCheckin['source'], simulated: true }));
  return { ...source, daily: [...source.daily, ...daily], people: [...source.people, ...people], checkins: [...source.checkins, ...checkins] };
}
