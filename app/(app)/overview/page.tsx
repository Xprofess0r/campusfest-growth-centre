import Link from 'next/link';
import { pageCtx, type SP } from '@/lib/page';
import { kpisFor } from '@/lib/data/repo';
import { insights } from '@/lib/alerts/insights';
import { FilterBar } from '@/components/FilterBar';
import { Badge, Empty, Meter, Sim, Stat, ratioSub } from '@/components/ui';
import { CpaChart, FunnelChart, TrendChart } from '@/components/charts';
import { inr, inr2, num, pct } from '@/lib/format';

export default async function Overview({ searchParams }: { searchParams: SP }) {
  const c = await pageCtx(searchParams); const k = await kpisFor(c.sb, c.ws, { mode: c.mode, date: c.date, campaignId: c.campaignId }); const ins = insights(k); const n = k.counts;
  const filterCampaigns = k.campaigns.map((x) => ({ id: x.campaignId, name: x.name }));
  const noData = n.identifiedExternal === 0; const missing = k.series.filter((p) => !p.hasSpendRecord).length;
  const tone = k.rates.showUp.status === 'provisional' ? 'amber' : undefined;
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-xl font-semibold">Overview</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600"><Badge tone={k.mode === 'demo' ? 'amber' : 'blue'}>{k.mode === 'demo' ? 'Demo mode' : 'Historical (read-only)'}</Badge><span>As of end of {k.asOfDate} IST</span><span>· Source {k.provenance.historyStart} → {k.provenance.historyEnd}</span>{k.targets.version && <span>· Source target: {k.targets.version}</span>}{k.provenance.simulatedRecordsIncluded > 0 && <><Sim /><span>{k.provenance.simulatedRecordsIncluded} simulated records included</span></>}{k.campaignId && <Badge tone="blue">Campaign {k.campaignId}</Badge>}</div></div>
        <FilterBar campaigns={filterCampaigns} mode={c.mode} date={c.date} campaignId={c.campaignId} /></header>
      {k.warnings.length > 0 && <ul className="space-y-1" aria-label="Data notes">{k.warnings.map((w) => <li key={w} className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{w}</li>)}</ul>}
      {noData ? <Empty title="No identified people on this date" hint={`Source records begin ${k.series.find((p) => p.identified > 0)?.date ?? '20 Jan 2025'}. Choose a later date.`} /> : (<>
        <section aria-label="Headline KPIs" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Verified external attendees" value={num(n.verifiedExternal)} sub={`${num(n.registeredVerified)} registered + ${num(n.unregisteredVerified)} unregistered (walk-ins)`} />
          <Stat label="Registered external people" value={num(n.registeredExternal)} sub={`any registration status · ${num(n.registeredCampaign)} campaign-attributed`} />
          <Stat label="Identified external people" value={num(n.identifiedExternal)} sub={`${num(n.campaignIdentified)} campaign-first-touch`} />
          <Stat label="Posted marketing spend" value={inr(k.spend.posted)} sub={k.budget.approved !== null ? `${inr(k.budget.remaining)} remaining of ${inr(k.budget.approved)}` : 'budget is event-wide (hidden under campaign filter)'} />
          <Stat label="Registration rate" value={pct(k.rates.registrationCvr)} sub={ratioSub(k.rates.registrationCvr) + ' campaign-identified'} />
          <Stat label={`Show-up (${k.rates.showUp.status.replace('_', ' ')})`} value={pct(k.rates.showUp)} sub={k.rates.showUp.status === 'not_applicable' ? 'event not started' : ratioSub(k.rates.showUp) + ' registered'} tone={tone} />
          <Stat label="No-show" value={k.rates.noShow.available ? pct(k.rates.noShow) : 'N/A'} sub={k.rates.noShow.available ? ratioSub(k.rates.noShow) : 'available once the event closes'} />
          <Stat label="Cost per verified attendee" value={inr2(k.spend.costPerAttendee.value)} sub={`cost per registration ${inr2(k.spend.costPerRegistration.value)}`} />
        </section>
        {k.targets.version && k.targets.identified !== null && (<section className="card space-y-3" aria-label="Source targets"><h2 className="font-semibold">Progress vs source target <span className="text-sm font-normal text-slate-500">({k.targets.version}, effective {k.targets.effectiveAt?.slice(0, 10)} · historical source, not the next-event plan)</span></h2>
          <Meter label="Identified external people" value={n.identifiedExternal} goal={k.targets.identified!} /><Meter label="Registrations" value={n.registeredExternal} goal={k.targets.registrations!} /><Meter label="Unique external visitors (verified)" value={n.verifiedExternal} goal={k.targets.visitors!} /></section>)}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="card" aria-label="Funnel"><h2 className="mb-2 font-semibold">Funnel (people)</h2><FunnelChart data={[{ stage: 'Campaign-identified', people: n.campaignIdentified }, { stage: 'Registered (campaign)', people: n.registeredCampaign }, { stage: 'Verified & registered (campaign)', people: n.verifiedCampaignRegistered }, { stage: 'Walk-ins (unregistered verified)', people: n.unregisteredVerified }]} /><p className="mt-1 text-xs text-slate-500">Walk-ins are shown separately; they are not part of the campaign funnel.</p></section>
          <section className="card" aria-label="Trend"><h2 className="mb-2 font-semibold">Trend to {k.asOfDate}</h2><TrendChart series={k.series} />{missing > 0 && <p className="mt-1 text-xs text-slate-500">{missing} day(s) have no spend record (shown as zero, not as missing data).</p>}</section>
        </div>
        {!k.campaignId && (<section className="card" aria-label="Campaign table"><div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Campaigns</h2><Link className="text-sm text-brand underline" href={`/campaigns?mode=${c.mode}&date=${c.date}`}>Manage plans →</Link></div>
          <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className="th">Campaign</th><th className="th">Identified</th><th className="th">Registered</th><th className="th">Verified</th><th className="th">Spend</th><th className="th">Reg. rate</th><th className="th">Show-up</th><th className="th">Cost / attendee</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{k.campaigns.map((r) => (<tr key={r.campaignId}><td className="td"><Link className="text-brand underline" href={`/overview?mode=${c.mode}&date=${c.date}&campaign=${r.campaignId}`}>{r.campaignId}</Link> {r.name}</td><td className="td tabular-nums">{num(r.identified)}</td><td className="td tabular-nums">{num(r.registered)}</td><td className="td tabular-nums">{num(r.verified)}</td><td className="td tabular-nums">{inr(r.spend)}</td><td className="td tabular-nums">{pct(r.registrationCvr)}</td><td className="td tabular-nums">{pct(r.showUp)}</td><td className="td tabular-nums">{inr2(r.costPerAttendee.value)}</td></tr>))}</tbody></table></div>
          {k.phase !== 'pre_event' && <div className="mt-4"><h3 className="mb-1 text-sm font-medium">Cost per verified attendee</h3><CpaChart data={k.campaigns.filter((r) => r.costPerAttendee.value !== null).map((r) => ({ name: r.campaignId, cpa: r.costPerAttendee.value! }))} /></div>}</section>)}
        <section className="card" aria-label="Insights"><h2 className="mb-2 font-semibold">Insights <span className="text-xs font-normal text-slate-500">rule-based from the numbers above; historical averages, no causal claims</span></h2>
          {ins.length === 0 ? <p className="text-sm text-slate-500">Nothing notable for this selection.</p> : <ul className="space-y-2">{ins.map((i, x) => (<li key={x} className="rounded-lg border border-slate-200 p-3 text-sm"><div className="flex items-center gap-2"><Badge tone={i.severity === 'action' ? 'red' : i.severity === 'watch' ? 'amber' : 'slate'}>{i.severity}</Badge><span className="font-medium">{i.title}</span></div><p className="mt-1 text-slate-600">{i.detail}{i.href && <> <Link className="text-brand underline" href={i.href}>Open</Link></>}</p></li>))}</ul>}</section>
      </>)}
    </div>
  );
}
