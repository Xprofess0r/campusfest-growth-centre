import { pageCtx, type SP } from '@/lib/page';
import { kpisFor, getPlanTargets, listScenarios } from '@/lib/data/repo';
import { presets } from '@/lib/forecast/forecast';
import { ForecastClient } from '@/components/ForecastClient';
export default async function Forecast({ searchParams }: { searchParams: SP }) {
  const c = await pageCtx(searchParams); const [k, t, sc] = await Promise.all([kpisFor(c.sb, c.ws, { mode: 'historical', date: '2025-04-20' }), getPlanTargets(c.sb, c.ws), listScenarios(c.sb, c.ws)]);
  const h = { audience: k.counts.campaignIdentified, registrationRate: Math.round((k.rates.registrationCvr.value ?? 0) * 10000) / 100, showupRate: Math.round((k.rates.showUp.value ?? 0) * 10000) / 100, walkins: k.counts.unregisteredVerified, spend: k.spend.posted };
  return (<div className="space-y-4"><h1 className="text-xl font-semibold">Forecast</h1><p className="text-sm text-slate-600">Attendees = audience × registration rate × show-up rate + walk-ins. A scenario calculation, not a prediction.</p><ForecastClient presets={presets(h, t?.budget_inr ?? 300000)} scenarios={sc} capacity={t?.capacity ?? null} /></div>);
}
