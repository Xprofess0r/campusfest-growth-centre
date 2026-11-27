import 'server-only';
import { redirect } from 'next/navigation';
import { serverClient } from '@/lib/supabase/server';
import { db } from '@/lib/api/http';
import type { Mode } from '@/lib/metrics/types';
import { isValidDate } from '@/lib/metrics/engine';
export const DEFAULT_DATE = '2025-04-20', MIN_DATE = '2025-01-15';
export type SP = Promise<Record<string, string | string[] | undefined>>;
export async function pageCtx(sp: SP) {
  const q = await sp; const one = (k: string) => (Array.isArray(q[k]) ? (q[k] as string[])[0] : (q[k] as string | undefined));
  const sb = await serverClient(); const { data: { user } } = await sb.auth.getUser(); if (!user) redirect('/login');
  const ws = db<string>(await sb.rpc('bootstrap_workspace'));
  const w = db<{ mode: Mode }[]>(await sb.from('workspaces').select('mode').eq('id', ws))?.[0];
  const mode: Mode = one('mode') === 'historical' || one('mode') === 'demo' ? (one('mode') as Mode) : (w?.mode ?? 'demo');
  const d = one('date'); const date = d && isValidDate(d) ? d : DEFAULT_DATE; const c = one('campaign'); const campaignId = c && /^C\d{2}$/.test(c) ? c : null;
  return { sb, ws, user, mode, date, campaignId, sp: { mode, date, campaign: campaignId } };
}
