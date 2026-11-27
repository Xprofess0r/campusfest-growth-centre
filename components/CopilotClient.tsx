'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, newKey } from '@/lib/client/api';
import { Badge, ErrorBox } from '@/components/ui';
interface Evidence { tool: string; label: string }
interface Proposal { id: string; expiresAt: string; summary: { title: string; priority: string; owner?: string; dueDate?: string; expectedOutcome: string; description?: string } }
interface Msg { role: 'user' | 'assistant'; content: string; evidence?: Evidence[]; proposals?: Proposal[] }
export function CopilotClient({ ctx, initial, threadId: t0 }: { ctx: { mode: 'historical' | 'demo'; date: string; campaignId: string | null }; initial: Msg[]; threadId: string | null }) {
  const router = useRouter(); const [msgs, setMsgs] = useState<Msg[]>(initial); const [input, setInput] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [thread, setThread] = useState(t0);
  const [state, setState] = useState<Record<string, string>>({}); const keys = useRef<Record<string, string>>({});
  async function send(text: string) {
    if (!text.trim() || busy) return; setErr(''); setBusy(true); setMsgs((m) => [...m, { role: 'user', content: text }]); setInput('');
    try { const r = await api<{ threadId: string; answer: string; evidence: Evidence[]; proposals: Proposal[] }>('POST', '/api/copilot', { message: text, threadId: thread, context: ctx }); setThread(r.threadId); setMsgs((m) => [...m, { role: 'assistant', content: r.answer, evidence: r.evidence, proposals: r.proposals }]); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Request failed'); } finally { setBusy(false); }
  }
  async function decide(p: Proposal, kind: 'confirm' | 'reject') {
    keys.current[p.id] ??= newKey() + newKey(); setState((s) => ({ ...s, [p.id]: 'working' }));
    try { const r = await api<{ status: string; alreadyConfirmed?: boolean }>('POST', `/api/actions/${p.id}/${kind}`, kind === 'confirm' ? { idempotencyKey: keys.current[p.id] } : undefined); setState((s) => ({ ...s, [p.id]: r.status })); router.refresh(); }
    catch (e) { setState((s) => ({ ...s, [p.id]: 'error:' + (e instanceof Error ? e.message : 'failed') })); }
  }
  return (<div className="space-y-3">
    <div className="text-xs text-slate-600">Answers use: <Badge tone={ctx.mode === 'demo' ? 'amber' : 'blue'}>{ctx.mode}</Badge> · as of {ctx.date} · {ctx.campaignId ? `campaign ${ctx.campaignId}` : 'all campaigns'}. Change filters on the Overview page.</div>
    <div className="card min-h-[320px] space-y-4" aria-live="polite" aria-label="Conversation">
      {msgs.length === 0 && <div className="text-sm text-slate-500"><p>Ask about KPIs, campaigns, budget, experiments or forecasts. Every number comes from live engine tools. Try:</p><div className="mt-2 flex flex-wrap gap-2">{['Which campaign is the most expensive per verified attendee?', 'What is our show-up rate and how was it computed?', 'How many people could a registration rescue reach?', 'Create a task to re-test the creator partnership spend'].map((s) => <button key={s} className="btn-ghost text-left" onClick={() => send(s)}>{s}</button>)}</div></div>}
      {msgs.map((m, i) => (<div key={i} className={m.role === 'user' ? 'ml-auto max-w-[85%] rounded-xl bg-brand px-3 py-2 text-sm text-white' : 'max-w-[92%] text-sm'}>
        <div className="whitespace-pre-wrap">{m.content}</div>
        {m.evidence && m.evidence.length > 0 && <div className="mt-2 flex flex-wrap gap-1" aria-label="Evidence">{m.evidence.map((e, j) => <Badge key={j}>{e.label}</Badge>)}</div>}
        {m.proposals?.map((p) => { const s = state[p.id]; return (<div key={p.id} className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3"><div className="text-xs font-semibold uppercase text-amber-800">Proposed task — not created yet</div><div className="mt-1 font-medium">{p.summary.title}</div><div className="text-xs text-slate-600">Priority {p.summary.priority}{p.summary.owner ? ` · owner ${p.summary.owner}` : ''}{p.summary.dueDate ? ` · due ${p.summary.dueDate}` : ''}</div><div className="text-xs text-slate-600">Expected: {p.summary.expectedOutcome}</div>
          {s === 'confirmed' ? <p className="mt-2 text-sm font-medium text-teal-800" role="status">Confirmed. Task created — see Tasks.</p> : s === 'rejected' ? <p className="mt-2 text-sm text-slate-700" role="status">Rejected. Nothing was created.</p> : (<div className="mt-2 flex gap-2"><button className="btn" disabled={s === 'working'} onClick={() => decide(p, 'confirm')}>Confirm & create task</button><button className="btn-ghost" disabled={s === 'working'} onClick={() => decide(p, 'reject')}>Reject</button></div>)}
          {s?.startsWith('error:') && <div className="mt-2"><ErrorBox message={s.slice(6)} /></div>}</div>); })}</div>))}
      {busy && <div className="text-sm text-slate-500" role="status">Thinking… running tools against the engine</div>}</div>
    {err && <ErrorBox message={err} />}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}><label className="sr-only" htmlFor="ci">Message</label><input id="ci" className="input" maxLength={2000} placeholder="Ask a question about CampusFest growth…" value={input} onChange={(e) => setInput(e.target.value)} /><button className="btn" disabled={busy || !input.trim()}>Send</button></form></div>);
}
