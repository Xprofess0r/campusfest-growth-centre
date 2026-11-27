'use client';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SeriesPoint } from '@/lib/metrics/engine';
export function FunnelChart({ data }: { data: { stage: string; people: number }[] }) {
  return (<div role="img" aria-label={'Funnel: ' + data.map((d) => `${d.stage} ${d.people}`).join(', ')} className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{ left: 30 }}><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" /><YAxis type="category" dataKey="stage" width={190} tick={{ fontSize: 12 }} /><Tooltip /><Bar dataKey="people" fill="#2563EB" /></BarChart></ResponsiveContainer></div>);
}
export function TrendChart({ series }: { series: SeriesPoint[] }) {
  return (<div role="img" aria-label="Cumulative identified, registered and verified people, with cumulative spend" className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={series}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={30} /><YAxis yAxisId="p" tick={{ fontSize: 11 }} /><YAxis yAxisId="s" orientation="right" tick={{ fontSize: 11 }} /><Tooltip /><Legend />
    <Line yAxisId="p" dataKey="identified" name="Identified (cum.)" stroke="#64748B" dot={false} /><Line yAxisId="p" dataKey="registered" name="Registered (cum.)" stroke="#2563EB" dot={false} /><Line yAxisId="p" dataKey="verified" name="Verified (cum.)" stroke="#0D9488" dot={false} /><Line yAxisId="s" dataKey="cumulativeSpend" name="Spend ₹ (cum.)" stroke="#D97706" dot={false} strokeDasharray="4 3" /></LineChart></ResponsiveContainer></div>);
}
export function CpaChart({ data }: { data: { name: string; cpa: number }[] }) {
  return (<div role="img" aria-label={'Cost per verified attendee by campaign: ' + data.map((d) => `${d.name} ${Math.round(d.cpa)}`).join(', ')} className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} /><YAxis tick={{ fontSize: 11 }} /><Tooltip formatter={(v) => '₹' + Math.round(Number(v))} /><Bar dataKey="cpa" fill="#D97706" /></BarChart></ResponsiveContainer></div>);
}
