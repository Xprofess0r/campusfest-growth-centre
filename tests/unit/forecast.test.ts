import { describe, it, expect } from 'vitest';
import { forecast, presets } from '@/lib/forecast/forecast';
const f = (o: object) => forecast({ audience: 3500, registrationRate: 80, showupRate: 68.75, walkins: 125, spend: 300000, ...o });
describe('T12 forecast presets', () => {
  it('2050 / 2220 / 2446 / 2225', () => {
    expect(f({}).attendees).toBe(2050); expect(f({ registrationRate: 82, showupRate: 73 }).attendees).toBe(2220);
    expect(f({ registrationRate: 85, showupRate: 78 }).attendees).toBe(2446); expect(f({ audience: 3500, registrationRate: 80, showupRate: 75 }).attendees).toBe(2225);
  });
  it('CPA, parity and decomposition match strategy doc', () => {
    const b = f({ registrationRate: 82, showupRate: 73, historicalAttendees: 2050, historicalSpend: 274000, baseline: { registrationRate: 80, showupRate: 68.75 } });
    expect(b.costPerAttendee).toBeCloseTo(135.135, 3); expect(b.attendeesNeededForCostParity).toBe(2245);
    expect(Math.round(b.decomposition!.registration)).toBe(48); expect(Math.round(b.decomposition!.showup)).toBe(122);
    expect(f({ registrationRate: 85, showupRate: 78 }).costPerAttendee).toBeCloseTo(122.65, 2);
  });
});
describe('T13 capacity and validation', () => {
  it('unknown capacity warns, no feasibility claim', () => { const r = f({}); expect(r.capacityStatus).toBe('unknown'); expect(r.warnings.join()).toMatch(/capacity is unknown/); });
  it('exceeded capacity warns', () => { const r = f({ capacity: 2000 }); expect(r.capacityStatus).toBe('exceeded'); expect(r.capacityExcess).toBe(50); });
  it('rejects out-of-range or fractional inputs and over-budget spend (no clamping)', () => {
    expect(() => f({ showupRate: 101 })).toThrow(); expect(() => f({ registrationRate: -1 })).toThrow(); expect(() => f({ audience: 10.5 })).toThrow(); expect(() => f({ spend: 300001, budgetLimit: 300000 })).toThrow(/exceeds/);
  });
  it('zero attendees -> CPA null', () => { const r = forecast({ audience: 0, registrationRate: 50, showupRate: 50, walkins: 0, spend: 1000 }); expect(r.costPerAttendee).toBeNull(); expect(JSON.stringify(r)).not.toMatch(/NaN|Infinity/); });
  it('presets label provenance', () => { const p = presets({ audience: 3500, registrationRate: 80, showupRate: 68.75, walkins: 125, spend: 274000 }, 300000); expect(p.map((x) => x.provenance)).toEqual(['observed', 'proposed', 'proposed']); });
});
import { mdePp } from '@/lib/forecast/stats';
describe('experiment power helper', () => {
  it('show-up test at 500/arm on a 68.75% baseline cannot reliably detect the proposed 5pp lift (MDE ≈ 8.2pp)', () => { expect(mdePp(0.6875, 500)).toBeCloseTo(8.2, 1); expect(mdePp(0.6875, 500)!).toBeGreaterThan(5); });
  it('returns null for degenerate inputs', () => { expect(mdePp(0, 100)).toBeNull(); expect(mdePp(0.5, 0)).toBeNull(); });
});
