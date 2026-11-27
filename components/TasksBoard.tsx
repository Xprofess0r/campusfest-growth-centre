'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client/api';
import { Badge, Empty, ErrorBox } from '@/components/ui';
import type { Task, Plan } from '@/lib/data/repo';
const COLS = [['todo', 'To do'], ['in_progress', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done']] as const;
const PR = ['low', 'medium', 'high', 'urgent'];
export function TasksBoard({ tasks, plans }: { tasks: Task[]; plans: Plan[] }) {
  const router = useRouter(); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [view, setView] = useState<'board' | 'list'>('board'); const [fp, setFp] = useState(''), [fo, setFo] = useState('');
  const [f, setF] = useState({ title: '', owner: '', priority: 'medium', due: '', plan: '', outcome: '' });
  async function run(fn: () => Promise<unknown>) { setErr(''); setBusy(true); try { await fn(); router.refresh(); } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(false); } }
  const shown = tasks.filter((t) => (!fp || t.priority === fp) && (!fo || (t.owner ?? '').toLowerCase().includes(fo.toLowerCase())));
  const patch = (t: Task, p: object) => run(() => api('PATCH', `/api/tasks/${t.id}`, { patch: p, expectedVersion: t.version }));
  const Card = ({ t }: { t: Task }) => (<li className="rounded-lg border border-slate-200 bg-white p-3 text-sm"><div className="flex items-start justify-between gap-2"><span className="font-medium">{t.title}</span><Badge tone={t.priority === 'urgent' ? 'red' : t.priority === 'high' ? 'amber' : 'slate'}>{t.priority}</Badge></div>
    <div className="mt-1 text-xs text-slate-500">{t.owner ?? 'unassigned'}{t.due_date ? ` · due ${t.due_date}` : ''}{t.created_via === 'copilot' ? ' · created via copilot (confirmed)' : ''}</div>{t.expected_outcome && <div className="mt-1 text-xs text-slate-600">Expected: {t.expected_outcome}</div>}
    <div className="mt-2 flex items-center gap-2"><label className="sr-only" htmlFor={`st${t.id}`}>Status</label><select id={`st${t.id}`} className="input !py-1 text-xs" value={t.status} disabled={busy} onChange={(e) => patch(t, { status: e.target.value })}>{COLS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><button className="btn-ghost !px-2 !py-1 text-xs" disabled={busy} onClick={() => confirm('Archive this task?') && patch(t, { deleted: true })}>Archive</button></div></li>);
  return (<div className="space-y-4">
    <form className="card grid gap-3 md:grid-cols-6" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('POST', '/api/tasks', { title: f.title, owner: f.owner || null, priority: f.priority, due_date: f.due || null, campaign_plan_id: f.plan || null, expected_outcome: f.outcome || null }); setF({ title: '', owner: '', priority: 'medium', due: '', plan: '', outcome: '' }); }); }}>
      <div className="md:col-span-2"><label className="label" htmlFor="tt">Title</label><input id="tt" className="input" required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
      <div><label className="label" htmlFor="to">Owner</label><input id="to" className="input" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} /></div>
      <div><label className="label" htmlFor="tp">Priority</label><select id="tp" className="input" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>{PR.map((p) => <option key={p}>{p}</option>)}</select></div>
      <div><label className="label" htmlFor="td">Due</label><input id="td" type="date" className="input" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></div>
      <div><label className="label" htmlFor="tc">Campaign plan</label><select id="tc" className="input" value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })}><option value="">none</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      <div className="md:col-span-5"><label className="label" htmlFor="tx">Expected outcome</label><input id="tx" className="input" maxLength={1000} value={f.outcome} onChange={(e) => setF({ ...f, outcome: e.target.value })} /></div><div className="flex items-end"><button className="btn w-full" disabled={busy || !f.title.trim()}>Add task</button></div></form>
    {err && <ErrorBox message={err} />}
    <div className="flex flex-wrap items-end gap-3"><div><label className="label" htmlFor="fp">Priority</label><select id="fp" className="input" value={fp} onChange={(e) => setFp(e.target.value)}><option value="">all</option>{PR.map((p) => <option key={p}>{p}</option>)}</select></div><div><label className="label" htmlFor="fo">Owner contains</label><input id="fo" className="input" value={fo} onChange={(e) => setFo(e.target.value)} /></div><button className="btn-ghost" onClick={() => setView(view === 'board' ? 'list' : 'board')}>{view === 'board' ? 'List view' : 'Board view'}</button></div>
    {tasks.length === 0 ? <Empty title="No tasks yet" hint="Add one above, or ask the copilot to propose one (you confirm before it is created)." /> : view === 'board'
      ? <div className="grid gap-3 md:grid-cols-4">{COLS.map(([s, l]) => (<section key={s} aria-label={l} className="rounded-xl bg-slate-100 p-3"><h2 className="mb-2 text-sm font-semibold">{l} <span className="text-slate-500">({shown.filter((t) => t.status === s).length})</span></h2><ul className="space-y-2">{shown.filter((t) => t.status === s).map((t) => <Card key={t.id} t={t} />)}</ul></section>))}</div>
      : <ul className="space-y-2">{shown.map((t) => <Card key={t.id} t={t} />)}</ul>}
  </div>);
}
