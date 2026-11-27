'use client';
import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, newKey } from '@/lib/client/api';
import { Badge, ErrorBox, Sim } from '@/components/ui';
import { inr, inr2, num, pct } from '@/lib/format';
import type { CampaignRow } from '@/lib/metrics/engine';
import type { Plan, PlanTargets } from '@/lib/data/repo';

type SortKey = 'campaignId' | 'identified' | 'registered' | 'verified' | 'spend' | 'cpa' | 'showUp';
export function CampaignsClient({ rows, plans, targets, mode, selected }: { rows: CampaignRow[]; plans: Plan[]; targets: PlanTargets | null; mode: 'historical' | 'demo'; selected: string | null }) {
  const router = useRouter(); const [sort, setSort] = useState<SortKey>('campaignId'); const [dir, setDir] = useState(1); const [q, setQ] = useState('');
  const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(false); const keyRef = useRef(newKey());
  const val = (r: CampaignRow): number | string => ({ campaignId: r.campaignId, identified: r.identified, registered: r.registered, verified: r.verified, spend: r.spend, cpa: r.costPerAttendee.value ?? Infinity, showUp: r.showUp.value ?? -1 })[sort];
  const list = useMemo(() => rows.filter((r) => (r.campaignId + r.name + r.channel).toLowerCase().includes(q.toLowerCase())).sort((a, b) => (val(a) > val(b) ? 1 : -1) * dir), [rows, q, sort, dir]);  // eslint-disable-line
  const plannedTotal = plans.reduce((a, p) => a + p.planned_budget_inr, 0); const ceiling = targets?.budget_inr ?? null;
  const sel = rows.find((r) => r.campaignId === selected) ?? null; const plan = plans.find((p) => p.source_campaign_id === selected) ?? null;
  async function run(fn: () => Promise<unknown>, done: string) { setErr(''); setOk(''); setBusy(true); try { await fn(); setOk(done); keyRef.current = newKey(); router.refresh(); } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(false); } }
  const th = (k: SortKey, l: string) => (<th className="th" aria-sort={sort === k ? (dir === 1 ? 'ascending' : 'descending') : 'none'}><button className="uppercase" onClick={() => (sort === k ? setDir(-dir) : (setSort(k), setDir(1)))}>{l}{sort === k ? (dir === 1 ? ' ▲' : ' ▼') : ''}</button></th>);
  return (
    <div className="space-y-5">
      <section className="card"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-semibold">Plan budget</h2><p className="text-sm text-slate-600">Planned total <b>{inr(plannedTotal)}</b> of approved plan budget <b>{inr(ceiling)}</b> · headroom <b>{ceiling === null ? 'N/A' : inr(ceiling - plannedTotal)}</b>. Planned budgets are editable plan amounts; posted spend (below) is read-only ledger data.</p></div>
        <div><label className="label" htmlFor="srch">Search</label><input id="srch" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="name, channel, ID" /></div></div></section>
      {err && <ErrorBox message={err} />}{ok && <div role="status" className="rounded-lg bg-teal-50 p-2 text-sm text-teal-800">{ok}</div>}
      <div className="card overflow-x-auto"><table className="w-full"><caption className="sr-only">Historical campaign performance (read-only)</caption><thead><tr>{th('campaignId', 'Campaign')}{th('identified', 'Identified')}{th('registered', 'Registered')}{th('verified', 'Verified')}{th('spend', 'Posted spend')}{th('showUp', 'Show-up')}{th('cpa', 'Cost / attendee')}<th className="th">Planned</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{list.map((r) => { const p = plans.find((x) => x.source_campaign_id === r.campaignId); return (<tr key={r.campaignId} className={r.campaignId === selected ? 'bg-blue-50' : ''}>
          <td className="td"><button className="text-left text-brand underline" onClick={() => router.push(`?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(location.search)), campaign: r.campaignId })}`)}>{r.campaignId} · {r.name}</button><div className="text-xs text-slate-500">{r.channel} · {r.ownerName}</div></td>
          <td className="td tabular-nums">{num(r.identified)}</td><td className="td tabular-nums">{num(r.registered)}</td><td className="td tabular-nums">{num(r.verified)}</td><td className="td tabular-nums">{inr(r.spend)}</td><td className="td tabular-nums">{pct(r.showUp)}</td><td className="td tabular-nums">{inr2(r.costPerAttendee.value)}</td><td className="td tabular-nums">{p ? inr(p.planned_budget_inr) : '—'} {p && <Badge>{p.status}</Badge>}</td></tr>); })}</tbody></table>
        {list.length === 0 && <p className="p-4 text-sm text-slate-500">No campaigns match “{q}”.</p>}</div>
      {sel && (<section className="card space-y-3" aria-label={`Plan for ${sel.name}`}><h2 className="font-semibold">{sel.campaignId} · {sel.name}</h2>
        <p className="text-sm text-slate-600">Historical (read-only): {num(sel.identified)} identified → {num(sel.registered)} registered → {num(sel.verified)} verified; posted spend {inr(sel.spend)}; show-up {pct(sel.showUp)}.</p>
        {plan ? <PlanForm key={plan.id + plan.version} plan={plan} busy={busy} onSave={(patch) => run(() => api('PATCH', `/api/campaigns/${plan.id}`, { patch, expectedVersion: plan.version }), 'Plan saved.')} onDelete={() => run(() => api('PATCH', `/api/campaigns/${plan.id}`, { patch: { deleted: true }, expectedVersion: plan.version }), 'Plan archived (soft-deleted; audit trail kept).')} /> : <p className="text-sm text-slate-500">No plan row for this campaign.</p>}</section>)}
      <NewPlan busy={busy} onCreate={(b) => run(() => api('POST', '/api/campaigns', b), 'Plan created.')} />
      {mode === 'demo' ? <DemoForms rows={rows} k={keyRef.current} busy={busy} run={run} /> : <p className="text-sm text-slate-500">Switch to Demo mode to enter simulated spend or check-ins. Historical mode is read-only.</p>}
    </div>
  );
}
function PlanForm({ plan, busy, onSave, onDelete }: { plan: Plan; busy: boolean; onSave: (p: object) => void; onDelete: () => void }) {
  const [f, setF] = useState({ name: plan.name, owner: plan.owner ?? '', status: plan.status, budget: String(plan.planned_budget_inr), start: plan.start_date ?? '', end: plan.end_date ?? '' });
  return (<form className="grid gap-3 md:grid-cols-3" onSubmit={(e) => { e.preventDefault(); onSave({ name: f.name, owner: f.owner || null, status: f.status, planned_budget_inr: Number(f.budget), start_date: f.start || null, end_date: f.end || null }); }}>
    <div><label className="label" htmlFor="pn">Plan name</label><input id="pn" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={120} /></div>
    <div><label className="label" htmlFor="po">Owner</label><input id="po" className="input" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} /></div>
    <div><label className="label" htmlFor="ps">Status</label><select id="ps" className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{['planned', 'active', 'paused', 'completed', 'cancelled'].map((s) => <option key={s}>{s}</option>)}</select></div>
    <div><label className="label" htmlFor="pb">Planned budget (₹, whole)</label><input id="pb" className="input" type="number" min={0} step={1} value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} required /></div>
    <div><label className="label" htmlFor="pst">Start</label><input id="pst" type="date" className="input" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></div>
    <div><label className="label" htmlFor="pe">End</label><input id="pe" type="date" className="input" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></div>
    <div className="flex gap-2 md:col-span-3"><button className="btn" disabled={busy}>Save plan (v{plan.version})</button><button type="button" className="btn-ghost" disabled={busy} onClick={() => confirm('Archive this plan? It can be audited but disappears from the list.') && onDelete()}>Archive</button></div></form>);
}
function NewPlan({ busy, onCreate }: { busy: boolean; onCreate: (b: object) => void }) {
  const [open, setOpen] = useState(false); const [f, setF] = useState({ name: '', owner: '', budget: '0' });
  if (!open) return <button className="btn-ghost" onClick={() => setOpen(true)}>+ New campaign plan</button>;
  return (<form className="card grid gap-3 md:grid-cols-4" onSubmit={(e) => { e.preventDefault(); onCreate({ name: f.name, owner: f.owner || null, planned_budget_inr: Number(f.budget), status: 'planned' }); setOpen(false); setF({ name: '', owner: '', budget: '0' }); }}>
    <div><label className="label" htmlFor="nn">Name</label><input id="nn" className="input" required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
    <div><label className="label" htmlFor="no">Owner</label><input id="no" className="input" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} /></div>
    <div><label className="label" htmlFor="nb">Planned budget (₹)</label><input id="nb" className="input" type="number" min={0} step={1} value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} /></div>
    <div className="flex items-end gap-2"><button className="btn" disabled={busy}>Create</button><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button></div></form>);
}
function DemoForms({ rows, k, busy, run }: { rows: CampaignRow[]; k: string; busy: boolean; run: (fn: () => Promise<unknown>, done: string) => void }) {
  const [s, setS] = useState({ c: rows[0]?.campaignId ?? 'C01', d: '2025-04-10', a: '', n: '' }); const [w, setW] = useState({ name: '', at: '2025-04-12T12:00' });
  return (<section className="card grid gap-6 md:grid-cols-2" aria-label="Simulated data entry"><div className="md:col-span-2 flex items-center gap-2"><h2 className="font-semibold">Simulated data entry</h2><Sim /><span className="text-xs text-slate-500">Stored in your workspace overlay only; source data is never modified. Reset any time in Settings.</span></div>
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => api('POST', '/api/demo/spend', { idempotencyKey: k, campaignId: s.c, date: s.d, amountInr: Number(s.a), note: s.n || undefined }), 'Simulated spend added.'); }}><h3 className="text-sm font-medium">Add spend (negative = credit)</h3>
      <div className="grid grid-cols-2 gap-2"><div><label className="label" htmlFor="sc">Campaign</label><select id="sc" className="input" value={s.c} onChange={(e) => setS({ ...s, c: e.target.value })}>{rows.map((r) => <option key={r.campaignId} value={r.campaignId}>{r.campaignId}</option>)}</select></div><div><label className="label" htmlFor="sd">Date</label><input id="sd" type="date" min="2025-01-15" max="2025-04-20" className="input" value={s.d} onChange={(e) => setS({ ...s, d: e.target.value })} /></div></div>
      <div><label className="label" htmlFor="sa">Amount (₹, whole, non-zero)</label><input id="sa" type="number" step={1} className="input" required value={s.a} onChange={(e) => setS({ ...s, a: e.target.value })} /></div><button className="btn" disabled={busy || !s.a || Number(s.a) === 0}>Add simulated spend</button></form>
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => api('POST', '/api/demo/checkin', { idempotencyKey: k, newWalkinName: w.name, occurredAt: w.at + ':00+05:30' }), 'Simulated walk-in check-in added.'); }}><h3 className="text-sm font-medium">Add verified walk-in (new external person)</h3>
      <div><label className="label" htmlFor="wn">Name</label><input id="wn" className="input" required maxLength={120} value={w.name} onChange={(e) => setW({ ...w, name: e.target.value })} /></div><div><label className="label" htmlFor="wa">Check-in time (IST, 12 Apr 10:00 – 13 Apr 20:00)</label><input id="wa" type="datetime-local" min="2025-04-12T10:00" max="2025-04-13T20:00" className="input" value={w.at} onChange={(e) => setW({ ...w, at: e.target.value })} /></div><button className="btn" disabled={busy || !w.name.trim()}>Add simulated check-in</button></form></section>);
}
