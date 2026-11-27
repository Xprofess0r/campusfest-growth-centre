/** Minimum detectable absolute lift for a two-proportion test (two-sided alpha 0.05, 80% power), normal approximation. Returns percentage points. */
export function mdePp(baselineRate: number, nPerArm: number): number | null {
  if (!(nPerArm > 0) || baselineRate <= 0 || baselineRate >= 1) return null;
  return (1.959964 + 0.841621) * Math.sqrt((2 * baselineRate * (1 - baselineRate)) / nPerArm) * 100;
}
