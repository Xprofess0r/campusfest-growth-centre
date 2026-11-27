import { z } from 'zod';

/** Percent inputs (0-100). A = U x R x S + W, rounded half-up. No silent clamping: invalid input is rejected. */
export const ForecastInput = z.object({
  audience: z.number().int().nonnegative(),
  registrationRate: z.number().min(0).max(100),
  showupRate: z.number().min(0).max(100),
  walkins: z.number().int().nonnegative(),
  spend: z.number().int().nonnegative(),
  capacity: z.number().int().positive().nullable().optional(),
  budgetLimit: z.number().int().nonnegative().nullable().optional(),
  historicalAttendees: z.number().int().positive().nullable().optional(),
  historicalSpend: z.number().int().nonnegative().nullable().optional(),
  baseline: z.object({ registrationRate: z.number(), showupRate: z.number() }).nullable().optional(),
});
export type ForecastInput = z.infer<typeof ForecastInput>;

export interface ForecastResult {
  inputs: ForecastInput; registrations: number; registeredAttendees: number; attendeesUnrounded: number; attendees: number;
  costPerAttendee: number | null; historicalCostPerAttendee: number | null; attendeesNeededForCostParity: number | null;
  capacityStatus: 'unknown' | 'within' | 'exceeded'; capacityExcess: number | null; decomposition: { registration: number; showup: number } | null;
  assumptions: string[]; warnings: string[];
}

const roundHalfUp = (x: number) => Math.floor(x + 0.5 + 1e-9);

export function forecast(raw: unknown): ForecastResult {
  const i = ForecastInput.parse(raw); // throws ZodError on invalid input
  if (i.budgetLimit != null && i.spend > i.budgetLimit) throw new Error(`Spend ${i.spend} exceeds approved budget limit ${i.budgetLimit}; reduce spend or change the limit explicitly.`);
  const regs = (i.audience * i.registrationRate) / 100;
  const regAtt = (regs * i.showupRate) / 100;
  const unrounded = regAtt + i.walkins;
  const attendees = roundHalfUp(unrounded);
  const warnings: string[] = [];
  const hist = i.historicalAttendees && i.historicalSpend != null ? i.historicalSpend / i.historicalAttendees : null;
  let capacityStatus: ForecastResult['capacityStatus'] = 'unknown'; let excess: number | null = null;
  if (i.capacity == null) warnings.push('Venue capacity is unknown: this is an uncapped forecast and feasibility cannot be confirmed until capacity is entered.');
  else if (attendees > i.capacity) { capacityStatus = 'exceeded'; excess = attendees - i.capacity; warnings.push(`Forecast ${attendees} exceeds capacity ${i.capacity} by ${excess}.`); }
  else capacityStatus = 'within';
  const cpa = attendees > 0 ? i.spend / attendees : null;
  if (cpa === null) warnings.push('Cost per attendee is N/A (zero forecast attendees).');
  if (hist !== null && cpa !== null && cpa > hist) warnings.push(`Forecast cost per attendee (${cpa.toFixed(2)}) is above the historical ${hist.toFixed(2)}.`);
  const b = i.baseline;
  const decomposition = b ? { registration: (i.audience * (i.registrationRate - b.registrationRate) / 100) * (b.showupRate / 100),
    showup: (i.audience * i.registrationRate / 100) * ((i.showupRate - b.showupRate) / 100) } : null;
  return { inputs: i, registrations: roundHalfUp(regs), registeredAttendees: roundHalfUp(regAtt), attendeesUnrounded: unrounded, attendees, costPerAttendee: cpa, historicalCostPerAttendee: hist,
    attendeesNeededForCostParity: hist ? Math.ceil(i.spend / hist) : null, capacityStatus, capacityExcess: excess, decomposition,
    assumptions: ['Audience, registration rate, show-up rate and walk-ins are held at the entered values.', 'No additional acquisition is assumed.', 'Rates are scenario assumptions, not predictions; no causal effect is implied.', 'No revenue or ROI is modelled (no ticket price in source).'], warnings };
}

/** Presets: baseline is derived from the live engine; base/stretch rates are PROPOSALS (docs/GROWTH_STRATEGY.md), editable, not source facts. */
export function presets(h: { audience: number; registrationRate: number; showupRate: number; walkins: number; spend: number }, budget: number) {
  return [
    { key: 'baseline', label: 'Historical baseline (observed)', provenance: 'observed', ...h },
    { key: 'base', label: 'Base case (proposed)', provenance: 'proposed', audience: h.audience, registrationRate: 82, showupRate: 73, walkins: h.walkins, spend: budget },
    { key: 'stretch', label: 'Stretch case (proposed)', provenance: 'proposed', audience: h.audience, registrationRate: 85, showupRate: 78, walkins: h.walkins, spend: budget },
  ];
}
