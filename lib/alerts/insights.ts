import type { Kpis } from '@/lib/metrics/engine';
import { inr, inr2, num, pct } from '@/lib/format';
export interface Insight { severity: 'info' | 'watch' | 'action'; title: string; detail: string; href?: string }
/** Deterministic, rule-based insights. Every figure is read from the KPI result; nothing is hardcoded. Historical averages only (no causal claims). */
export function insights(k: Kpis): Insight[] {
  const out: Insight[] = []; const cs = k.campaigns.filter((c) => c.costPerAttendee.value !== null);
  if (k.phase !== 'pre_event' && cs.length >= 2) {
    const sorted = [...cs].sort((a, b) => b.costPerAttendee.value! - a.costPerAttendee.value!); const hi = sorted[0]!, lo = sorted.at(-1)!;
    out.push({ severity: 'action', title: `${hi.name} costs the most per verified attendee`, detail: `${inr2(hi.costPerAttendee.value)} (${inr(hi.spend)} / ${num(hi.verified)}) vs ${inr2(lo.costPerAttendee.value)} for ${lo.name}. Historical average, not a marginal return.`, href: `/campaigns?campaign=${hi.campaignId}` });
  }
  const shows = k.campaigns.filter((c) => c.showUp.value !== null && c.registered > 0 && k.phase !== 'pre_event');
  if (shows.length >= 2) { const w = [...shows].sort((a, b) => a.showUp.value! - b.showUp.value!)[0]!; out.push({ severity: 'watch', title: `${w.name} has the lowest show-up`, detail: `${pct(w.showUp)} (${num(w.showUp.numerator)} of ${num(w.showUp.denominator)} registered) vs ${pct(k.rates.showUp)} overall.`, href: `/campaigns?campaign=${w.campaignId}` }); }
  if (k.budget.approved !== null && k.budget.remaining !== null) out.push({ severity: k.budget.remaining < 0 ? 'action' : 'info', title: k.budget.remaining < 0 ? 'Posted spend exceeds approved budget' : 'Budget headroom', detail: `${inr(k.spend.posted)} posted of ${inr(k.budget.approved)} approved (${k.targets.version}); ${inr(k.budget.remaining)} remaining.`, href: '/campaigns' });
  if (k.rescue.eligiblePeople > 0) out.push({ severity: 'info', title: 'Registration-rescue pool', detail: `${num(k.rescue.eligiblePeople)} people started registration without completing and have not opted out (${num(k.rescue.optedOutExcluded)} excluded). Consent is not established in the data.`, href: '/experiments' });
  if (k.spend.negativeCreditsInr < 0) out.push({ severity: 'info', title: 'Spend includes credits', detail: `Posted spend is net of ${inr(-k.spend.negativeCreditsInr)} in negative ledger adjustments.` });
  if (k.targets.attainment.visitors?.value != null && k.phase !== 'pre_event') out.push({ severity: 'info', title: 'Attendance vs source target', detail: `${num(k.counts.verifiedExternal)} verified of ${num(k.targets.visitors)} (${pct(k.targets.attainment.visitors, 1)}) under "${k.targets.version}".` });
  for (const w of k.warnings.slice(0, 2)) out.push({ severity: 'watch', title: 'Data note', detail: w });
  return out;
}
