'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client/api';
import { ErrorBox } from '@/components/ui';
import type { PlanTargets } from '@/lib/data/repo';
export function SettingsClient({ mode, targets }: { mode: string; targets: PlanTargets }) {
  const router = useRouter(); const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [rs, setRs] = useState('');
  const [t, setT] = useState({ a: String(targets.audience_goal), r: String(targets.registration_goal), at: String(targets.attendee_goal), b: String(targets.budget_inr), c: targets.capacity ? String(targets.capacity) : '' });
  async function run(fn: () => Promise<unknown>, done: string) { setErr(''); setOk(''); try { await fn(); setOk(done); router.refresh(); } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); } }
  const f = (id: string, l: string, k: keyof typeof t) => (<div><label className="label" htmlFor={id}>{l}</label><input id={id} type="number" min={0} className="input" value={t[k]} onChange={(e) => setT({ ...t, [k]: e.target.value })} /></div>);
  return (<div className="space-y-5">{err && <ErrorBox message={err} />}{ok && <div role="status" className="rounded-lg bg-teal-50 p-2 text-sm text-teal-800">{ok}</div>}
    <section className="card space-y-2"><h2 className="font-semibold">Default mode</h2><p className="text-sm text-slate-600">Historical = source only, read-only. Demo = source plus your workspace&apos;s <b>simulated</b> records.</p>
      <div className="flex gap-2">{['demo', 'historical'].map((m) => <button key={m} className={mode === m ? 'btn' : 'btn-ghost'} onClick={() => run(() => api('POST', '/api/workspace/mode', { mode: m }), `Default mode set to ${m}.`)}>{m}</button>)}</div></section>
    <section className="card space-y-3"><h2 className="font-semibold">Next-event plan targets <span className="text-xs font-normal text-slate-500">v{targets.version} · editable; separate from the historical source targets</span></h2>
      <form className="grid gap-3 sm:grid-cols-5" onSubmit={(e) => { e.preventDefault(); run(() => api('PATCH', '/api/plan-targets', { expectedVersion: targets.version, patch: { audience_goal: Number(t.a), registration_goal: Number(t.r), attendee_goal: Number(t.at), budget_inr: Number(t.b), capacity: t.c ? Number(t.c) : null } }), 'Plan targets saved.'); }}>{f('ta', 'Audience goal', 'a')}{f('tr', 'Registration goal', 'r')}{f('tat', 'Attendee goal', 'at')}{f('tb', 'Budget ceiling (₹)', 'b')}{f('tc', 'Venue capacity', 'c')}<div className="sm:col-span-5"><button className="btn">Save targets</button></div></form>
      <p className="text-xs text-slate-500">The budget ceiling cannot be set below the total of campaign plan budgets. Capacity is unknown in the source; leave blank until confirmed.</p></section>
    <section className="card space-y-2"><h2 className="font-semibold">Reset demo workspace</h2><p className="text-sm text-slate-600">Deletes your plans, tasks, experiments, scenarios, simulated records, proposals and chat, then re-seeds from the source. Source data is untouched.</p>
      <div className="flex items-end gap-2"><div><label className="label" htmlFor="rs">Type RESET to confirm</label><input id="rs" className="input" value={rs} onChange={(e) => setRs(e.target.value)} /></div><button className="btn-ghost" disabled={rs !== 'RESET'} onClick={() => run(async () => { await api('POST', '/api/demo/reset', { confirm: 'RESET' }); setRs(''); }, 'Workspace reset.')}>Reset</button></div></section></div>);
}
