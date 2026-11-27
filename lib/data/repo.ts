import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { computeKpis, type Kpis } from '@/lib/metrics/engine';
import type { Mode, SourceData } from '@/lib/metrics/types';
import { mergeOverlay, type OverlayRows } from './overlay';
import { db } from '@/lib/api/http';

let cache: { data: SourceData; exp: number } | null = null;
/** Source is immutable after import; cached per server instance for 10 minutes. Loaded via the name-free SECURITY DEFINER snapshot RPC. */
export async function getSource(sb: SupabaseClient): Promise<SourceData> {
  if (cache && cache.exp > Date.now()) return cache.data;
  const data = db<SourceData>(await sb.rpc('get_source_snapshot'));
  if (!data?.people?.length) throw new Error('Source data is not imported yet. Run `npm run import:source` (see README).');
  cache = { data, exp: Date.now() + 600_000 }; return data;
}
export async function getOverlay(sb: SupabaseClient, ws: string): Promise<OverlayRows> {
  const [daily, people, checkins] = await Promise.all([
    sb.from('overlay_daily').select('activity_id,campaign_id,activity_date,marketing_spend_inr').eq('workspace_id', ws),
    sb.from('overlay_people').select('person_id,first_seen_at,first_touch_source,first_campaign_id').eq('workspace_id', ws),
    sb.from('overlay_checkins').select('event_id,person_id,registration_id,campaign_id,occurred_at,result,verification,source').eq('workspace_id', ws)]);
  return { daily: db(daily) ?? [], people: db(people) ?? [], checkins: db(checkins) ?? [] };
}
/** historical = source only (read-only). demo = source + this workspace's simulated overlay. */
export async function loadData(sb: SupabaseClient, ws: string, mode: Mode): Promise<SourceData> {
  const src = await getSource(sb); return mode === 'historical' ? src : mergeOverlay(src, await getOverlay(sb, ws));
}
export async function kpisFor(sb: SupabaseClient, ws: string, p: { mode: Mode; date: string; campaignId?: string | null }): Promise<Kpis> {
  return computeKpis(await loadData(sb, ws, p.mode), { asOfDate: p.date, mode: p.mode, campaignId: p.campaignId });
}
export async function listPlans(sb: SupabaseClient, ws: string) { return db<Plan[]>(await sb.from('campaign_plans').select('*').eq('workspace_id', ws).is('deleted_at', null).order('source_campaign_id', { nullsFirst: false }).order('name')) ?? []; }
export async function getPlanTargets(sb: SupabaseClient, ws: string) { const r = db<PlanTargets[]>(await sb.from('plan_targets').select('*').eq('workspace_id', ws).order('effective_at', { ascending: false }).order('created_at', { ascending: false }).limit(1)); return r?.[0] ?? null; }
export async function listTasks(sb: SupabaseClient, ws: string, f: { status?: string; campaignPlanId?: string } = {}) {
  let q = sb.from('tasks').select('*').eq('workspace_id', ws).is('deleted_at', null).order('created_at', { ascending: false }); if (f.status) q = q.eq('status', f.status); if (f.campaignPlanId) q = q.eq('campaign_plan_id', f.campaignPlanId);
  return db<Task[]>(await q) ?? [];
}
export async function listExperiments(sb: SupabaseClient, ws: string, status?: string) { let q = sb.from('experiments').select('*').eq('workspace_id', ws).is('deleted_at', null).order('created_at'); if (status) q = q.eq('status', status); return db<Experiment[]>(await q) ?? []; }
export async function listObservations(sb: SupabaseClient, ws: string) { return db<Observation[]>(await sb.from('experiment_observations').select('*').eq('workspace_id', ws).order('observed_at', { ascending: false })) ?? []; }
export async function listScenarios(sb: SupabaseClient, ws: string) { return db<Scenario[]>(await sb.from('scenarios').select('*').eq('workspace_id', ws).order('created_at', { ascending: false })) ?? []; }

export interface Plan { id: string; source_campaign_id: string | null; name: string; channel: string | null; target_audience: string | null; objective: string | null; owner: string | null; status: string; planned_budget_inr: number; start_date: string | null; end_date: string | null; version: number }
export interface PlanTargets { id: string; audience_goal: number; registration_goal: number; attendee_goal: number; budget_inr: number; capacity: number | null; version: number; effective_at: string }
export interface Task { id: string; campaign_plan_id: string | null; experiment_id: string | null; title: string; description: string | null; owner: string | null; priority: string; status: string; due_date: string | null; expected_outcome: string | null; created_via: string; version: number; created_at: string }
export interface Experiment { id: string; name: string; hypothesis: string; primary_metric: string; baseline: number | null; threshold_value: number; threshold_unit: string; control_n: number | null; treatment_n: number | null; planned_budget: number; owner: string | null; start_date: string | null; end_date: string | null; status: string; decision: string | null; guardrails: string[]; provenance: string; version: number; campaign_plan_id: string | null }
export interface Observation { id: string; experiment_id: string; observed_at: string; arm: string; eligible_n: number; outcomes_n: number; spend: number; metric: string; provenance: string }
export interface Scenario { id: string; name: string; audience: number; registration_rate: number; showup_rate: number; walkins: number; spend: number; capacity: number | null; assumptions: string | null; created_at: string }
