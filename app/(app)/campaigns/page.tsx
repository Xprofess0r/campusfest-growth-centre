import { pageCtx, type SP } from '@/lib/page';
import { kpisFor, listPlans, getPlanTargets } from '@/lib/data/repo';
import { FilterBar } from '@/components/FilterBar';
import { CampaignsClient } from '@/components/CampaignsClient';
import { Badge, Sim } from '@/components/ui';
export default async function Campaigns({ searchParams }: { searchParams: SP }) {
  const c = await pageCtx(searchParams); const [k, plans, targets] = await Promise.all([kpisFor(c.sb, c.ws, { mode: c.mode, date: c.date }), listPlans(c.sb, c.ws), getPlanTargets(c.sb, c.ws)]);
  return (<div className="space-y-5"><header className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-xl font-semibold">Campaigns</h1><div className="mt-1 flex items-center gap-2 text-xs text-slate-600"><Badge tone={k.mode === 'demo' ? 'amber' : 'blue'}>{k.mode}</Badge><span>as of {k.asOfDate}</span>{k.provenance.simulatedRecordsIncluded > 0 && <Sim />}</div></div>
    <FilterBar campaigns={k.campaigns.map((x) => ({ id: x.campaignId, name: x.name }))} mode={c.mode} date={c.date} campaignId={c.campaignId} /></header>
    <CampaignsClient rows={k.campaigns} plans={plans} targets={targets} mode={c.mode} selected={c.campaignId} /></div>);
}
