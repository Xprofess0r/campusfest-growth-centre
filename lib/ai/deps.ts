import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from '@/lib/api/http';
import { kpisFor, listExperiments, listPlans, listTasks, getPlanTargets } from '@/lib/data/repo';
import type { Mode } from '@/lib/metrics/types';
import type { ToolDeps } from './tools';

export function supabaseDeps(sb: SupabaseClient, ws: string, mode: Mode): ToolDeps {
  return {
    kpis: (p) => kpisFor(sb, ws, { mode, date: p.date, campaignId: p.campaignId }),
    async budget({ date }) {
      const [k, plans, t] = await Promise.all([kpisFor(sb, ws, { mode, date }), listPlans(sb, ws), getPlanTargets(sb, ws)]);
      const posted = new Map(k.campaigns.map((c) => [c.campaignId, c.spend]));
      return { asOfDate: date, mode, postedHistoricalSpendInr: k.spend.posted, approvedSourceBudgetInr: k.budget.approved, sourceTargetVersion: k.targets.version, workspacePlanBudgetInr: t?.budget_inr ?? null, workspaceCapacity: t?.capacity ?? null,
        plannedTotalInr: plans.reduce((a, p) => a + p.planned_budget_inr, 0), plans: plans.map((p) => ({ id: p.id, name: p.name, status: p.status, plannedBudgetInr: p.planned_budget_inr, postedSpendInr: p.source_campaign_id ? (posted.get(p.source_campaign_id) ?? 0) : null })),
        note: 'Planned budgets are editable plan amounts; posted spend is historical ledger data. They are different things.' };
    },
    experiments: async (status) => (await listExperiments(sb, ws, status)).map((e) => ({ id: e.id, name: e.name, hypothesis: e.hypothesis, primaryMetric: e.primary_metric, threshold: `${e.threshold_value} ${e.threshold_unit}`, controlN: e.control_n, treatmentN: e.treatment_n, plannedBudgetInr: e.planned_budget, owner: e.owner, status: e.status, decision: e.decision, provenance: e.provenance })),
    tasks: async (f) => (await listTasks(sb, ws, f)).map((t) => ({ id: t.id, title: t.title, description: t.description, owner: t.owner, priority: t.priority, status: t.status, due_date: t.due_date, expected_outcome: t.expected_outcome, created_via: t.created_via })),
    async proposeTask(a) {
      const r = db<{ id: string; expires_at: string }>(await sb.rpc('create_action_proposal', { p_ws: ws, p_type: 'create_task', p_payload: a, p_ttl_minutes: 30 }));
      return { id: r.id, expiresAt: r.expires_at };
    },
  };
}
