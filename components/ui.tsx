import type { Ratio } from '@/lib/metrics/types';
import { num, pct } from '@/lib/format';
export const Badge = ({ children, tone = 'slate' }: { children: React.ReactNode; tone?: 'slate' | 'amber' | 'blue' | 'green' | 'red' }) => {
  const t = { slate: 'bg-slate-100 text-slate-700', amber: 'bg-amber-100 text-amber-800', blue: 'bg-blue-100 text-blue-800', green: 'bg-teal-100 text-teal-800', red: 'bg-red-100 text-red-800' }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${t}`}>{children}</span>;
};
export const Sim = () => <Badge tone="amber">Simulated</Badge>;
export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'amber' }) {
  return (<div className="card"><div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div><div className={`mt-1 text-2xl font-semibold tabular-nums ${tone === 'amber' ? 'text-amber-700' : ''}`}>{value}</div>{sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}</div>);
}
export const ratioSub = (r: Ratio) => (r.denominator ? `${num(r.numerator)} of ${num(r.denominator)}` : 'no denominator');
export const Meter = ({ label, value, goal }: { label: string; value: number; goal: number }) => {
  const p = goal > 0 ? Math.min(100, (value / goal) * 100) : 0;
  return (<div><div className="mb-1 flex justify-between text-sm"><span>{label}</span><span className="tabular-nums text-slate-600">{num(value)} / {num(goal)} ({goal ? pct(value / goal, 1) : 'N/A'})</span></div>
    <div className="h-2 rounded-full bg-slate-200" role="progressbar" aria-label={label} aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}><div className="h-2 rounded-full bg-brand" style={{ width: `${p}%` }} /></div></div>);
};
export const Empty = ({ title, hint }: { title: string; hint?: string }) => (<div className="card py-10 text-center"><div className="font-medium">{title}</div>{hint && <div className="mt-1 text-sm text-slate-500">{hint}</div>}</div>);
export const ErrorBox = ({ message }: { message: string }) => (<div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{message}</div>);
