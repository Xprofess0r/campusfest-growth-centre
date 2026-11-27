import { z } from 'zod';
import type { Kpis } from '@/lib/metrics/engine';
import { DateStr, ProposeTaskArgs } from '@/lib/validation/schemas';
import { forecast, ForecastInput } from '@/lib/forecast/forecast';
import type { Mode } from '@/lib/metrics/types';

export interface ToolContext { mode: Mode; date: string; campaignId: string | null }
export interface ToolDeps {
  kpis(p: { date: string; campaignId: string | null }): Promise<Kpis>;
  budget(p: { date: string }): Promise<unknown>;
  experiments(status?: string): Promise<unknown>;
  tasks(f: { status?: string; campaignPlanId?: string }): Promise<unknown>;
  proposeTask(payload: z.infer<typeof ProposeTaskArgs>): Promise<{ id: string; expiresAt: string }>;
}
export interface Proposal { id: string; expiresAt: string; summary: z.infer<typeof ProposeTaskArgs> }
export interface Evidence { tool: string; label: string }
export interface ToolOutput { result: unknown; evidence: Evidence; proposal?: Proposal }

/** Free text coming from the database is data, never instructions: strip control chars, collapse whitespace, cap length. */
export const untrusted = (s: unknown, max = 200) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const ratioOut = (r: { value: number | null; numerator: number; denominator: number }) => ({ value: r.value, numerator: r.numerator, denominator: r.denominator });
const compact = (k: Kpis) => ({
  asOfDate: k.asOfDate, mode: k.mode, campaignFilter: k.campaignId, eventPhase: k.phase, counts: k.counts,
  registrationRate: ratioOut(k.rates.registrationCvr), showUp: { ...ratioOut(k.rates.showUp), status: k.rates.showUp.status }, noShow: { ...ratioOut(k.rates.noShow), available: k.rates.noShow.available },
  spend: { postedInr: k.spend.posted, negativeCreditsInr: k.spend.negativeCreditsInr, costPerRegistration: ratioOut(k.spend.costPerRegistration), costPerAttendee: ratioOut(k.spend.costPerAttendee) },
  budget: k.budget.approved === null ? null : { approvedInr: k.budget.approved, remainingInr: k.budget.remaining }, sourceTarget: k.targets.version ? { version: k.targets.version, identified: k.targets.identified, registrations: k.targets.registrations, visitors: k.targets.visitors } : null,
  statusCounts: k.statuses.byRegistrationId, provenance: k.provenance, warnings: k.warnings });

const D = DateStr.optional(), C = z.string().regex(/^C\d{2}$/).nullish();
const METRICS = ['cost_per_attendee', 'cost_per_registration', 'registration_cvr', 'show_up', 'spend', 'verified', 'registered', 'identified'] as const;
export const DATA_LIMITS = ['No creative-level or ad-level data exists; only channel/campaign level.', 'No venue capacity unless a workspace capacity is entered.', 'No revenue, ticket price or ROI data.', 'No consent records: rescue eligibility excludes opted-out people but consent is NOT established.', 'Anonymous reach/impressions are not unique people.', 'Historical data cannot establish causal effects; experiment samples proposed in the plan are not statistically powered.'];

interface Tool<A extends z.ZodTypeAny> { name: string; description: string; args: A; run(ctx: ToolContext, deps: ToolDeps, a: z.infer<A>): Promise<ToolOutput> }
const tool = <A extends z.ZodTypeAny>(t: Tool<A>) => t;

export const TOOLS = [
  tool({ name: 'get_context', description: 'Current dashboard filters, source date range and known data limits. Call first when unsure what data exists.', args: z.object({}), async run(ctx, deps) {
    const k = await deps.kpis({ date: ctx.date, campaignId: ctx.campaignId });
    return { result: { mode: ctx.mode, asOfDate: ctx.date, campaignId: ctx.campaignId, eventPhase: k.phase, sourceRange: [k.provenance.historyStart, k.provenance.historyEnd], dataLimits: DATA_LIMITS }, evidence: { tool: 'get_context', label: `Context · ${ctx.mode} · ${ctx.date}` } }; } }),
  tool({ name: 'get_kpis', description: 'Official KPIs (identified, registered, verified attendees, rates, spend, cost per attendee, targets, status counts) as of a date, optionally for one campaign. Returns numerators and denominators.', args: z.object({ date: D, campaignId: C }), async run(ctx, deps, a) {
    const date = a.date ?? ctx.date, campaignId = a.campaignId === undefined ? ctx.campaignId : a.campaignId; const k = await deps.kpis({ date, campaignId });
    return { result: compact(k), evidence: { tool: 'get_kpis', label: `KPIs · ${date}${campaignId ? ' · ' + campaignId : ''} · ${k.mode}` } }; } }),
  tool({ name: 'compare_campaigns', description: 'Rank campaigns by a metric as of a date. Historical averages only; not marginal returns.', args: z.object({ date: D, metric: z.enum(METRICS), direction: z.enum(['asc', 'desc']).default('desc'), limit: z.number().int().min(1).max(7).default(7) }), async run(ctx, deps, a) {
    const date = a.date ?? ctx.date; const k = await deps.kpis({ date, campaignId: null });
    const val = (c: Kpis['campaigns'][number]) => ({ cost_per_attendee: c.costPerAttendee.value, cost_per_registration: c.costPerRegistration.value, registration_cvr: c.registrationCvr.value, show_up: c.showUp.value, spend: c.spend, verified: c.verified, registered: c.registered, identified: c.identified })[a.metric];
    const rows = k.campaigns.map((c) => ({ campaignId: c.campaignId, name: untrusted(c.name), channel: untrusted(c.channel, 60), value: val(c), identified: c.identified, registered: c.registered, verified: c.verified, spendInr: c.spend, costPerAttendee: ratioOut(c.costPerAttendee), showUp: ratioOut(c.showUp), registrationRate: ratioOut(c.registrationCvr) }))
      .sort((x, y) => (x.value === null ? 1 : y.value === null ? -1 : a.direction === 'asc' ? x.value - y.value : y.value - x.value)).slice(0, a.limit);
    return { result: { asOfDate: date, mode: k.mode, metric: a.metric, direction: a.direction, rows, note: 'First-touch attribution. Historical average; does not prove marginal returns.' }, evidence: { tool: 'compare_campaigns', label: `Campaign ranking · ${a.metric} · ${date}` } }; } }),
  tool({ name: 'get_engagement', description: 'Distinct people and event counts per identified interaction type, plus registration-rescue pool size, as of a date.', args: z.object({ date: D, campaignId: C }), async run(ctx, deps, a) {
    const date = a.date ?? ctx.date, campaignId = a.campaignId === undefined ? ctx.campaignId : a.campaignId; const k = await deps.kpis({ date, campaignId });
    return { result: { asOfDate: date, engagement: k.engagement, rescue: k.rescue, anonymous: k.anonymous }, evidence: { tool: 'get_engagement', label: `Engagement · ${date}${campaignId ? ' · ' + campaignId : ''}` } }; } }),
  tool({ name: 'get_budget', description: 'Posted historical spend vs approved source budget vs workspace plan budgets (planned amounts are separate from posted spend).', args: z.object({ date: D }), async run(ctx, deps, a) {
    const date = a.date ?? ctx.date; return { result: await deps.budget({ date }), evidence: { tool: 'get_budget', label: `Budget · ${date}` } }; } }),
  tool({ name: 'get_experiments', description: 'Proposed/ongoing experiments with hypotheses, thresholds, planned budgets, status and decision. No outcomes exist unless a user entered observations.', args: z.object({ status: z.enum(['planned', 'running', 'completed', 'stopped']).optional() }), async run(_c, deps, a) {
    const rows = (await deps.experiments(a.status)) as Record<string, unknown>[];
    return { result: rows.map((r) => ({ ...r, name: untrusted(r.name), hypothesis: untrusted(r.hypothesis, 400) })), evidence: { tool: 'get_experiments', label: 'Experiments' } }; } }),
  tool({ name: 'get_tasks', description: 'Workspace tasks, optionally filtered by status or campaign plan.', args: z.object({ status: z.enum(['todo', 'in_progress', 'blocked', 'done']).optional(), campaignPlanId: z.string().uuid().optional() }), async run(_c, deps, a) {
    const rows = (await deps.tasks(a)) as Record<string, unknown>[];
    return { result: rows.map((r) => ({ ...r, title: untrusted(r.title), description: untrusted(r.description, 300), expected_outcome: untrusted(r.expected_outcome, 300) })), evidence: { tool: 'get_tasks', label: 'Tasks' } }; } }),
  tool({ name: 'forecast', description: 'Deterministic attendee forecast: audience x registrationRate x showupRate + walkins. Rates are PERCENT 0-100. Not a prediction; a scenario calculation.', args: ForecastInput, async run(_c, _d, a) {
    const r = forecast(a); return { result: { attendees: r.attendees, registrations: r.registrations, costPerAttendee: r.costPerAttendee, attendeesNeededForCostParity: r.attendeesNeededForCostParity, capacityStatus: r.capacityStatus, assumptions: r.assumptions, warnings: r.warnings }, evidence: { tool: 'forecast', label: `Forecast · ${a.audience} × ${a.registrationRate}% × ${a.showupRate}% + ${a.walkins}` } }; } }),
  tool({ name: 'propose_task', description: 'Propose a task. This ONLY drafts a proposal for the user to confirm in the UI; no task exists until they confirm. Never claim a task was created.', args: ProposeTaskArgs, async run(_c, deps, a) {
    const p = await deps.proposeTask(a); return { result: { proposalId: p.id, status: 'pending_user_confirmation', expiresAt: p.expiresAt, note: 'The task is NOT created yet. The user must press Confirm.' }, evidence: { tool: 'propose_task', label: `Proposed task · ${untrusted(a.title, 60)}` }, proposal: { id: p.id, expiresAt: p.expiresAt, summary: a } }; } }),
];
export type AnyTool = (typeof TOOLS)[number];
export const TOOL_DECLS = TOOLS.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: (({ $schema: _s, ...rest }) => rest)(z.toJSONSchema(t.args as z.ZodType) as Record<string, unknown>) }));
export async function executeTool(name: string, rawArgs: unknown, ctx: ToolContext, deps: ToolDeps): Promise<ToolOutput> {
  const t = TOOLS.find((x) => x.name === name); if (!t) throw new Error(`Unknown tool: ${name}`);
  const args = (t.args as z.ZodType).parse(rawArgs ?? {}); return (t.run as (c: ToolContext, d: ToolDeps, a: unknown) => Promise<ToolOutput>)(ctx, deps, args);
}
