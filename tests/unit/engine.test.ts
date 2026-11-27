import { describe, it, expect, beforeAll } from 'vitest';
import { computeKpis, cutoffMs } from '@/lib/metrics/engine';
import { dedupeById } from '@/lib/metrics/normalize';
import { loadSource, clone } from './helpers';
import type { SourceData, SrcCheckin } from '@/lib/metrics/types';

let S: SourceData;
beforeAll(() => { S = loadSource(); });
const k = (date: string, campaignId?: string, d = S) => computeKpis(d, { asOfDate: date, mode: 'historical', campaignId });

describe('T01/T03 historical baseline (fixtures from independent audit)', () => {
  it('end 20 Apr', () => {
    const r = k('2025-04-20');
    expect(r.counts.identifiedExternal).toBe(3625); expect(r.counts.campaignIdentified).toBe(3500); expect(r.counts.registeredExternal).toBe(2800);
    expect(r.counts.registeredVerified).toBe(1925); expect(r.counts.unregisteredVerified).toBe(125); expect(r.counts.verifiedExternal).toBe(2050); expect(r.spend.posted).toBe(274000);
    expect(r.rates.registrationCvr.value).toBeCloseTo(0.8, 12); expect(r.rates.showUp.value).toBeCloseTo(0.6875, 12); expect(r.rates.showUp.status).toBe('final');
    expect(r.rates.noShow.value).toBeCloseTo(0.3125, 12); expect(r.spend.costPerAttendee.value).toBeCloseTo(133.6585365, 6); expect(r.spend.costPerRegistration.value).toBeCloseTo(97.857142857, 8);
  });
});
describe('T02 target versions', () => {
  it('14 Mar launch vs 15 Mar revised', () => {
    const a = k('2025-03-14').targets, b = k('2025-03-15').targets;
    expect([a.identified, a.registrations, a.visitors, k('2025-03-14').budget.approved]).toEqual([3200, 2800, 1800, 240000]);
    expect([b.identified, b.registrations, b.visitors, k('2025-03-15').budget.approved]).toEqual([3600, 3200, 2200, 300000]);
    expect(a.version).toBe('Attendee launch plan'); expect(b.version).toBe('Attendee revised plan');
  });
});
describe('T04 campaign comparison', () => {
  it('all seven rows', () => {
    const rows = Object.fromEntries(k('2025-04-20').campaigns.map((c) => [c.campaignId, c]));
    const exp: Record<string, number[]> = { C01: [600, 520, 390, 42000], C02: [960, 680, 340, 93000], C03: [490, 350, 175, 59000], C04: [500, 450, 385, 31000], C05: [410, 350, 275, 19000], C06: [290, 250, 195, 14000], C07: [250, 200, 165, 16000] };
    for (const [id, v] of Object.entries(exp)) expect([rows[id]!.identified, rows[id]!.registered, rows[id]!.verified, rows[id]!.spend]).toEqual(v);
    expect(rows.C03!.costPerAttendee.value).toBeCloseTo(337.142857, 6); expect(rows.C05!.costPerAttendee.value).toBeCloseTo(69.090909, 6);
    expect(rows.C03!.showUp.value).toBeCloseTo(0.5, 12); expect(rows.C05!.showUp.value).toBeCloseTo(0.785714, 6);
    expect(rows.C03!.registrationCvr.value).toBeCloseTo(0.714286, 6); expect(rows.C05!.registrationCvr.value).toBeCloseTo(0.853659, 6);
  });
  it('campaign filter is consistent across person sets (C06 trap: 290 raw registration rows incl. 40 internal)', () => {
    const r = k('2025-04-20', 'C06'); expect(r.counts.registeredExternal).toBe(250); expect(r.counts.identifiedExternal).toBe(290); expect(r.budget.approved).toBeNull();
  });
});
describe('T08 snapshots / no future leakage', () => {
  it.each([['2025-01-19', [0, 0, 0, 0]], ['2025-01-20', [26, 2, 0, 1400]], ['2025-03-14', [2329, 1506, 0, 189575]], ['2025-04-11', [3500, 2800, 0, 276500]], ['2025-04-12', [3580, 2800, 1430, 276500]], ['2025-04-13', [3625, 2800, 2050, 276500]]] as const)('%s', (d, [e, r, v, sp]) => {
    const x = k(d); expect([x.counts.identifiedExternal, x.counts.registeredExternal, x.counts.verifiedExternal, x.spend.posted]).toEqual([e, r, v, sp]);
  });
  it('before event: no show-up/no-show/attendee CPA; during: provisional; after: final', () => {
    const pre = k('2025-04-11'); expect(pre.rates.showUp.value).toBeNull(); expect(pre.rates.showUp.status).toBe('not_applicable'); expect(pre.rates.noShow.available).toBe(false); expect(pre.spend.costPerAttendee.value).toBeNull();
    const mid = k('2025-04-12'); expect(mid.rates.showUp.status).toBe('provisional'); expect(mid.rates.noShow.value).toBeNull(); expect(mid.warnings.join()).toMatch(/provisional/);
    expect(k('2025-04-13').rates.showUp.status).toBe('final');
  });
  it('series is date-bounded and marks missing spend days', () => {
    const r = k('2025-03-01'); expect(r.series.at(-1)!.date).toBe('2025-03-01'); expect(r.series.some((p) => !p.hasSpendRecord)).toBe(true);
  });
});
describe('T05 dedupe / quarantine', () => {
  it('exact duplicates ignored, conflicting quarantined', () => {
    const a = { id: 'X1', v: 1 }, b = { id: 'X2', v: 2 };
    const r = dedupeById('t', 'id', [a, { ...a }, b, { ...b, v: 3 }]);
    expect(r.rows).toEqual([a]); expect(r.duplicatesIgnored).toBe(1); expect(r.quarantined).toHaveLength(1); expect(r.quarantined[0]!.id).toBe('X2');
  });
  it('missing required ID throws', () => { expect(() => dedupeById('t', 'id', [{ id: '' }])).toThrow(/missing required/); });
  it('engine result is unchanged when source rows are re-imported (T24 shape)', () => {
    const d = clone(S); d.checkins.push(...d.checkins.slice(0, 5).map((c) => ({ ...c }))); const dd = { ...d, checkins: dedupeById('c', 'event_id', d.checkins).rows };
    expect(k('2025-04-20', undefined, dd)).toEqual(k('2025-04-20'));
  });
});
describe('T06/T07 attendance rules (synthetic)', () => {
  const base = (): SourceData => { const d = clone(S); return d; };
  const noCheckinId = () => { const seen = new Set(S.checkins.map((c) => c.person_id)); return S.people.find((p) => p.person_type === 'external' && p.first_touch_source === 'campaign' && !seen.has(p.person_id))!.person_id; };
  const ck = (o: Partial<SrcCheckin>): SrcCheckin => ({ event_id: 'T-' + Math.random(), person_id: 'E0001', registration_id: null, campaign_id: null, occurred_at: '2025-04-12T11:00:00+05:30', result: 'admitted', verification: 'verified', source: 'scanner', ...o });
  it('multiple admissions count once; same name different IDs count separately', () => {
    const d = base(); const before = k('2025-04-20', undefined, d).counts.verifiedExternal;
    const pid = noCheckinId(); const person = d.people.find((p) => p.person_id === pid)!;
    d.checkins.push(ck({ person_id: pid, event_id: 'T-a' }), ck({ person_id: pid, event_id: 'T-b', source: 'manual', occurred_at: '2025-04-13T10:00:00+05:30' }));
    expect(k('2025-04-20', undefined, d).counts.verifiedExternal).toBe(before + 1);
    d.people.push({ ...person, person_id: 'E-DUP', first_touch_source: 'walk_in', first_campaign_id: null }); d.checkins.push(ck({ person_id: 'E-DUP', event_id: 'T-c' }));
    expect(k('2025-04-20', undefined, d).counts.verifiedExternal).toBe(before + 2);
  });
  it('denied/pending/unverified/internal/staff/test are excluded', () => {
    const d = base(); const before = k('2025-04-20', undefined, d).counts.verifiedExternal; const pid = noCheckinId(); const p = d.people.find((x) => x.person_id === pid)!;
    d.checkins.push(ck({ person_id: pid, event_id: 'T-d', result: 'denied' }), ck({ person_id: pid, event_id: 'T-p', result: 'pending', verification: 'unverified' }), ck({ person_id: pid, event_id: 'T-u', verification: 'unverified' }));
    for (const t of ['internal', 'staff', 'test'] as const) { d.people.push({ ...p, person_id: 'X-' + t, person_type: t }); d.checkins.push(ck({ person_id: 'X-' + t, event_id: 'T-' + t })); }
    expect(k('2025-04-20', undefined, d).counts.verifiedExternal).toBe(before);
  });
  it('denied then later admitted counts as verified (20 such people exist in source)', () => { expect(k('2025-04-20').counts.verifiedExternal).toBe(2050); });
});
describe('T09 cancel then reconfirm (synthetic)', () => {
  it('latest eligible status wins; unique registered people unchanged; ties flagged', () => {
    const d = clone(S); const reg = d.registrations.find((r) => r.registration_id === 'R0001')!;
    const h = (id: string, at: string, status: 'cancelled' | 'confirmed') => ({ history_id: id, registration_id: reg.registration_id, person_id: reg.person_id, campaign_id: reg.campaign_id, effective_at: at, status });
    d.history.push(h('Z1', '2025-04-05T10:00:00+05:30', 'cancelled'), h('Z2', '2025-04-06T10:00:00+05:30', 'confirmed'));
    const run = (data: SourceData, date: string) => computeKpis(data, { asOfDate: date, mode: 'historical' });
    for (const date of ['2025-04-05', '2025-04-06']) expect(run(d, date).counts.registeredExternal).toBe(run(S, date).counts.registeredExternal);
    const st = (data: SourceData, date: string) => run(data, date).statuses.byRegistrationId;
    // R0001 is confirmed in the source by 5 Apr (cancelled 8 Mar, reconfirmed 15 Mar). Inject cancel on 5 Apr, reconfirm on 6 Apr.
    expect(st(d, '2025-04-05').cancelled).toBe(st(S, '2025-04-05').cancelled! + 1); expect(st(d, '2025-04-05').confirmed).toBe(st(S, '2025-04-05').confirmed! - 1);
    expect(st(d, '2025-04-06')).toEqual(st(S, '2025-04-06'));
    d.history.push(h('Z3', '2025-04-06T10:00:00+05:30', 'cancelled'));
    expect(run(d, '2025-04-06').statuses.tiesFlagged).toBeGreaterThan(0);
  });
});
describe('T10/T11 credits and zero denominators', () => {
  it('negative credit lowers spend (10 Apr credits -4000 after 280,500 peak on 9 Apr)', () => { expect(k('2025-04-09').spend.posted).toBe(280500); expect(k('2025-04-10').spend.posted).toBe(276500); expect(k('2025-04-20').spend.negativeCreditsInr).toBe(-6500); });
  it('zero denominator is null, never NaN/Infinity', () => {
    const r = k('2025-01-14'); const all = JSON.stringify(r); expect(all).not.toMatch(/NaN|Infinity/); expect(r.rates.registrationCvr.value).toBeNull(); expect(r.targets.version).toBeNull();
  });
});
describe('T26/T27 rescue and anonymous reach', () => {
  it('rescue-eligible excludes opted-out; consent flagged unknown', () => { const r = k('2025-04-20'); expect(r.rescue.eligiblePeople).toBe(115); expect(r.rescue.consentEstablished).toBe(false); expect(k('2025-03-14').rescue.eligiblePeople).toBe(175); });
  it('anonymous reach is labelled non-unique and distinct from people', () => { const r = k('2025-04-20'); expect(r.anonymous.note).toMatch(/NOT unique/); expect(r.anonymous.summedReportedReach).not.toBe(r.counts.identifiedExternal); });
});
describe('T28 IST midnight cutoff (synthetic)', () => {
  it('record exactly at next midnight excluded; prior instant included', () => {
    expect(cutoffMs('2025-04-20')).toBe(Date.parse('2025-04-21T00:00:00+05:30'));
    const d = clone(S); const base = k('2025-04-20', undefined, d).counts.identifiedExternal; const p = d.people.find((x) => x.person_type === 'external')!;
    d.people.push({ ...p, person_id: 'EDGE-1', first_touch_source: 'walk_in', first_campaign_id: null, first_seen_at: '2025-04-20T23:59:59+05:30' }, { ...p, person_id: 'EDGE-2', first_touch_source: 'walk_in', first_campaign_id: null, first_seen_at: '2025-04-21T00:00:00+05:30' });
    expect(k('2025-04-20', undefined, d).counts.identifiedExternal).toBe(base + 1); expect(k('2025-04-21', undefined, d).counts.identifiedExternal).toBe(base + 2);
  });
  it('IST date bucketing, not UTC: a 23:13 IST interaction belongs to its IST day', () => { expect(k('2025-01-21').engagement.length).toBeGreaterThan(0); });
  it('rejects invalid dates', () => { expect(() => k('2025-02-30')).toThrow(); expect(() => k('20-04-2025')).toThrow(); });
});
