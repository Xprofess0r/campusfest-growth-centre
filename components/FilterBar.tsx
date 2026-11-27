'use client';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
export function FilterBar({ campaigns, mode, date, campaignId }: { campaigns: { id: string; name: string }[]; mode: string; date: string; campaignId: string | null }) {
  const r = useRouter(), path = usePathname(), sp = useSearchParams();
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp.toString()); if (v) n.set(k, v); else n.delete(k); r.push(`${path}?${n.toString()}`); };
  return (
    <div className="flex flex-wrap items-end gap-3" role="group" aria-label="Dashboard filters">
      <div><label className="label" htmlFor="f-mode">Mode</label><select id="f-mode" className="input" value={mode} onChange={(e) => set('mode', e.target.value)}><option value="demo">Demo (source + simulated)</option><option value="historical">Historical (source only)</option></select></div>
      <div><label className="label" htmlFor="f-date">As of (end of day, IST)</label><input id="f-date" type="date" className="input" min="2025-01-15" max="2025-04-20" value={date} onChange={(e) => e.target.value && set('date', e.target.value)} /></div>
      <div><label className="label" htmlFor="f-camp">Campaign</label><select id="f-camp" className="input" value={campaignId ?? ''} onChange={(e) => set('campaign', e.target.value)}><option value="">All campaigns</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.id} · {c.name}</option>)}</select></div>
    </div>
  );
}
