'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client/api';
import { Badge, ErrorBox, Sim } from '@/components/ui';
import { inr, pct } from '@/lib/format';
import type { Experiment, Observation } from '@/lib/data/repo';

export function ExperimentsClient({ experiments, observations, showupBaseline, mde }: { experiments: Experiment[]; observations: Observation[]; showupBaseline: number | null; mde: Record<string, number | null> }) {
  const router = useRouter(); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>) { setErr(''); setBusy(true); try { await fn(); router.refresh(); } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(false); } }
  const total = experiments.reduce((a, e) => a + e.planned_budget, 0);
  return (<div className="space-y-4">
    <p className="text-sm text-slate-600">Five <b>proposed</b> pilots from the growth strategy. Thresholds and sample sizes are proposals, not results. Pilot budgets (total {inr(total)}) are reserved subsets and are <b>not</b> added to campaign plan totals.</p>
    {err && <ErrorBox message={err} />}
    {experiments.map((e) => { const obs = observations.filter((o) => o.experiment_id === e.id); const arm = (a: string) => obs.filter((o) => o.arm === a).reduce((s, o) => ({ n: s.n + o.eligible_n, k: s.k + o.outcomes_n }), { n: 0, k: 0 }); const c = arm('control'), t = arm('treatment'); const m = mde[e.id];
      return (<article key={e.id} className="card space-y-3" aria-label={e.name}>
        <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{e.name}</h2><Badge tone={e.status === 'running' ? 'green' : 'slate'}>{e.status}</Badge><Badge tone="blue">{e.provenance}</Badge>{e.decision && <Badge tone="amber">decision: {e.decision}</Badge>}</div>
        <p className="text-sm">{e.hypothesis}</p>
        <dl className="grid gap-2 text-sm sm:grid-cols-4"><div><dt className="text-xs text-slate-500">Primary metric</dt><dd>{e.primary_metric}</dd></div><div><dt className="text-xs text-slate-500">Success threshold</dt><dd>{e.threshold_value} {e.threshold_unit}</dd></div><div><dt className="text-xs text-slate-500">Sample (control / treatment)</dt><dd>{e.control_n ?? 'TBD'} / {e.treatment_n ?? 'TBD'}</dd></div><div><dt className="text-xs text-slate-500">Reserved budget · owner</dt><dd>{inr(e.planned_budget)} · {e.owner ?? '—'}</dd></div></dl>
        <p className="text-xs text-slate-500">Guardrails: {e.guardrails.join(', ') || '—'}</p>
        {m != null && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Power check: with {e.control_n} per arm on the observed {pct(showupBaseline, 2)} show-up, the smallest reliably detectable lift is about {m.toFixed(1)} percentage points (80% power, α=0.05){m > e.threshold_value ? `, above the ${e.threshold_value} pp threshold — this sample is underpowered for the proposed threshold.` : '.'}</p>}
        <div className="text-sm"><b>Observations</b> {obs.length === 0 ? <span className="text-slate-500">none entered — results are N/A, nothing is fabricated.</span> : <span>control {c.k}/{c.n}{c.n ? ` (${pct(c.k / c.n)})` : ''} vs treatment {t.k}/{t.n}{t.n ? ` (${pct(t.k / t.n)})` : ''} {obs.some((o) => o.provenance === 'simulated') && <Sim />}</span>}</div>
        <ExpEdit e={e} busy={busy} onSave={(patch) => run(() => api('PATCH', `/api/experiments/${e.id}`, { patch, expectedVersion: e.version }))} onObs={(b) => run(() => api('POST', `/api/experiments/${e.id}/observations`, b))} />
      </article>); })}
  </div>);
}
function ExpEdit({ e, busy, onSave, onObs }: { e: Experiment; busy: boolean; onSave: (p: object) => void; onObs: (b: object) => void }) {
  const [f, setF] = useState({ status: e.status, decision: e.decision ?? '', owner: e.owner ?? '', start: e.start_date ?? '', end: e.end_date ?? '' }); const [o, setO] = useState({ arm: 'control', n: '', k: '' });
  return (<details className="rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-medium">Edit / record observation</summary>
    <form className="mt-3 grid gap-3 sm:grid-cols-5" onSubmit={(ev) => { ev.preventDefault(); onSave({ status: f.status, decision: f.decision || null, owner: f.owner || null, start_date: f.start || null, end_date: f.end || null }); }}>
      <div><label className="label" htmlFor={`s${e.id}`}>Status</label><select id={`s${e.id}`} className="input" value={f.status} onChange={(x) => setF({ ...f, status: x.target.value })}>{['planned', 'running', 'completed', 'stopped'].map((s) => <option key={s}>{s}</option>)}</select></div>
      <div><label className="label" htmlFor={`d${e.id}`}>Decision</label><select id={`d${e.id}`} className="input" value={f.decision} onChange={(x) => setF({ ...f, decision: x.target.value })}><option value="">none</option>{['scale', 'change', 'stop', 'iterate'].map((s) => <option key={s}>{s}</option>)}</select></div>
      <div><label className="label" htmlFor={`o${e.id}`}>Owner</label><input id={`o${e.id}`} className="input" value={f.owner} onChange={(x) => setF({ ...f, owner: x.target.value })} /></div>
      <div><label className="label" htmlFor={`a${e.id}`}>Start</label><input id={`a${e.id}`} type="date" className="input" value={f.start} onChange={(x) => setF({ ...f, start: x.target.value })} /></div>
      <div><label className="label" htmlFor={`b${e.id}`}>End</label><input id={`b${e.id}`} type="date" className="input" value={f.end} onChange={(x) => setF({ ...f, end: x.target.value })} /></div>
      <div className="sm:col-span-5"><button className="btn" disabled={busy}>Save (v{e.version})</button></div></form>
    <form className="mt-4 grid gap-3 sm:grid-cols-4" onSubmit={(ev) => { ev.preventDefault(); onObs({ arm: o.arm, eligible_n: Number(o.n), outcomes_n: Number(o.k), metric: e.primary_metric, provenance: 'simulated' }); setO({ ...o, n: '', k: '' }); }}>
      <div><label className="label" htmlFor={`oa${e.id}`}>Arm</label><select id={`oa${e.id}`} className="input" value={o.arm} onChange={(x) => setO({ ...o, arm: x.target.value })}><option>control</option><option>treatment</option></select></div>
      <div><label className="label" htmlFor={`on${e.id}`}>Eligible people</label><input id={`on${e.id}`} type="number" min={0} className="input" required value={o.n} onChange={(x) => setO({ ...o, n: x.target.value })} /></div>
      <div><label className="label" htmlFor={`ok${e.id}`}>Outcomes</label><input id={`ok${e.id}`} type="number" min={0} className="input" required value={o.k} onChange={(x) => setO({ ...o, k: x.target.value })} /></div>
      <div className="flex items-end"><button className="btn-ghost" disabled={busy}>Add simulated observation</button></div></form></details>);
}
