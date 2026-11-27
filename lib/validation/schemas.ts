import { z } from 'zod';
export const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');
export const ModeS = z.enum(['historical', 'demo']);
export const Uuid = z.string().uuid();
const Opt = <T extends z.ZodTypeAny>(s: T) => s.nullable().optional();
export const AnalyticsQuery = z.object({ mode: ModeS.default('demo'), date: DateStr, campaignId: z.string().regex(/^C\d{2}$/).nullish() });
export const PlanPatch = z.object({
  name: z.string().trim().min(1).max(120).optional(), channel: Opt(z.string().max(80)), target_audience: Opt(z.string().max(300)), objective: Opt(z.string().max(300)), owner: Opt(z.string().max(80)),
  status: z.enum(['planned', 'active', 'paused', 'completed', 'cancelled']).optional(), planned_budget_inr: z.number().int().min(0).max(100_000_000).optional(), start_date: Opt(DateStr), end_date: Opt(DateStr), deleted: z.boolean().optional(),
}).strict().refine((p) => !p.start_date || !p.end_date || p.end_date >= p.start_date, 'end_date must not precede start_date');
export const PlanCreate = PlanPatch.refine((p) => !!p.name, 'name is required');
export const PlanUpdate = z.object({ patch: PlanPatch, expectedVersion: z.number().int().positive() });
export const TargetsPatch = z.object({ patch: z.object({ audience_goal: z.number().int().min(0).optional(), registration_goal: z.number().int().min(0).optional(), attendee_goal: z.number().int().min(0).optional(), budget_inr: z.number().int().min(0).optional(), capacity: z.number().int().positive().nullable().optional() }).strict(), expectedVersion: z.number().int().positive() });
export const TaskCreate = z.object({ title: z.string().trim().min(1).max(200), description: Opt(z.string().max(2000)), owner: Opt(z.string().max(80)), priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'), status: z.enum(['todo', 'in_progress', 'blocked', 'done']).default('todo'), due_date: Opt(DateStr), expected_outcome: Opt(z.string().max(1000)), campaign_plan_id: Opt(Uuid), experiment_id: Opt(Uuid) }).strict();
export const TaskUpdate = z.object({ patch: TaskCreate.partial().extend({ deleted: z.boolean().optional() }), expectedVersion: z.number().int().positive() });
export const ExperimentPatch = z.object({ name: z.string().trim().min(1).max(120).optional(), hypothesis: z.string().min(1).max(1000).optional(), primary_metric: z.string().min(1).max(80).optional(), baseline: Opt(z.number()), threshold_value: z.number().optional(), threshold_unit: z.string().max(40).optional(),
  control_n: Opt(z.number().int().min(0)), treatment_n: Opt(z.number().int().min(0)), planned_budget: z.number().int().min(0).optional(), owner: Opt(z.string().max(80)), start_date: Opt(DateStr), end_date: Opt(DateStr), status: z.enum(['planned', 'running', 'completed', 'stopped']).optional(), decision: Opt(z.enum(['scale', 'change', 'stop', 'iterate'])), campaign_plan_id: Opt(Uuid) }).strict();
export const ExperimentUpdate = z.object({ patch: ExperimentPatch, expectedVersion: z.number().int().positive() });
export const ObservationCreate = z.object({ arm: z.enum(['control', 'treatment']), eligible_n: z.number().int().min(0), outcomes_n: z.number().int().min(0), spend: z.number().int().min(0).default(0), metric: z.string().min(1).max(80), provenance: z.enum(['simulated', 'observed']).default('simulated') }).strict().refine((o) => o.outcomes_n <= o.eligible_n, 'outcomes cannot exceed eligible');
export const ScenarioCreate = z.object({ name: z.string().trim().min(1).max(100), audience: z.number().int().min(0), registration_rate: z.number().min(0).max(100), showup_rate: z.number().min(0).max(100), walkins: z.number().int().min(0), spend: z.number().int().min(0), capacity: z.number().int().positive().nullable().optional(), assumptions: z.string().max(1000).optional() }).strict();
export const DemoSpend = z.object({ idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{4,60}$/), campaignId: z.string().regex(/^C\d{2}$/), date: DateStr, amountInr: z.number().int().refine((n) => n !== 0, 'non-zero'), note: z.string().max(200).optional() });
export const DemoCheckin = z.object({ idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{4,60}$/), personId: z.string().max(40).optional(), newWalkinName: z.string().trim().min(1).max(120).optional(), occurredAt: z.string().refine((s) => !Number.isNaN(Date.parse(s)) && /[+-]\d\d:\d\d$|Z$/.test(s), 'ISO timestamp with offset') }).refine((c) => !!c.personId !== !!c.newWalkinName, 'provide exactly one of personId or newWalkinName');
export const ConfirmBody = z.object({ idempotencyKey: z.string().min(8).max(80) });
export const ResetBody = z.object({ confirm: z.literal('RESET') });
export const ModeBody = z.object({ mode: ModeS });
export const CopilotBody = z.object({ message: z.string().trim().min(1).max(2000), threadId: Uuid.nullish(), context: z.object({ mode: ModeS, date: DateStr, campaignId: z.string().regex(/^C\d{2}$/).nullish() }) });
export const ProposeTaskArgs = z.object({ title: z.string().trim().min(1).max(200), description: z.string().max(2000).optional(), owner: z.string().max(80).optional(), priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'), dueDate: DateStr.optional(), campaignPlanId: Uuid.optional(), experimentId: Uuid.optional(), expectedOutcome: z.string().min(1).max(1000) });
