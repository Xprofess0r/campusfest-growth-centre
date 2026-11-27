import { z } from 'zod';
import { route, body } from '@/lib/api/http';
import { forecast, ForecastInput } from '@/lib/forecast/forecast';
import { kpisFor, getPlanTargets } from '@/lib/data/repo';
const Body = ForecastInput.pick({ audience: true, registrationRate: true, showupRate: true, walkins: true, spend: true }).extend({ capacity: z.number().int().positive().nullable().optional() });
/** Server-side, deterministic. Historical baseline and the approved budget limit come from the engine / plan targets, not from the client. */
export const POST = route({ limit: 120 }, async ({ req, sb, ws }) => {
  const b = await body(req, Body); const [k, t] = await Promise.all([kpisFor(sb, ws, { mode: 'historical', date: '2025-04-20' }), getPlanTargets(sb, ws)]);
  return forecast({ ...b, capacity: b.capacity ?? t?.capacity ?? null, budgetLimit: t?.budget_inr ?? null, historicalAttendees: k.counts.verifiedExternal || null, historicalSpend: k.spend.posted,
    baseline: k.rates.registrationCvr.value !== null && k.rates.showUp.value !== null ? { registrationRate: k.rates.registrationCvr.value * 100, showupRate: k.rates.showUp.value * 100 } : null });
});
