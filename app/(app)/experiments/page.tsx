import { pageCtx, type SP } from '@/lib/page';
import { kpisFor, listExperiments, listObservations } from '@/lib/data/repo';
import { mdePp } from '@/lib/forecast/stats';
import { ExperimentsClient } from '@/components/ExperimentsClient';
export default async function Experiments({ searchParams }: { searchParams: SP }) {
  const c = await pageCtx(searchParams); const [exps, obs, k] = await Promise.all([listExperiments(c.sb, c.ws), listObservations(c.sb, c.ws), kpisFor(c.sb, c.ws, { mode: 'historical', date: '2025-04-20' })]);
  const base = k.rates.showUp.value; const mde: Record<string, number | null> = {};
  for (const e of exps) mde[e.id] = e.primary_metric === 'showup_lift_pp' && base !== null && e.control_n ? mdePp(base, e.control_n) : null;
  return (<div className="space-y-4"><h1 className="text-xl font-semibold">Experiments</h1><ExperimentsClient experiments={exps} observations={obs} showupBaseline={base} mde={mde} /></div>);
}
