import type { Ratio } from '@/lib/metrics/types';
export const inr = (n: number | null | undefined) => (n === null || n === undefined ? 'N/A' : '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(n)));
export const inr2 = (n: number | null | undefined) => (n === null || n === undefined ? 'N/A' : '₹' + new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n));
export const num = (n: number | null | undefined) => (n === null || n === undefined ? 'N/A' : new Intl.NumberFormat('en-IN').format(n));
export const pct = (r: Ratio | number | null | undefined, d = 2) => { const v = r !== null && typeof r === 'object' ? r.value : (r ?? null); return v === null ? 'N/A' : (v * 100).toFixed(d).replace(/\.?0+$/, '') + '%'; };
