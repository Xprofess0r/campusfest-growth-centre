import { route, body, query, db } from '@/lib/api/http';
import { AnalyticsQuery, PlanCreate } from '@/lib/validation/schemas';
import { kpisFor, listPlans, getPlanTargets } from '@/lib/data/repo';
export const GET = route({}, async ({ req, sb, ws }) => { const q = query(req, AnalyticsQuery); const [k, plans, targets] = await Promise.all([kpisFor(sb, ws, { ...q, campaignId: null }), listPlans(sb, ws), getPlanTargets(sb, ws)]); return { asOfDate: k.asOfDate, mode: k.mode, campaigns: k.campaigns, plans, planTargets: targets }; });
export const POST = route({ limit: 40 }, async ({ req, sb, ws }) => { const b = await body(req, PlanCreate); return db(await sb.rpc('upsert_campaign_plan', { p_ws: ws, p_id: null, p_patch: b, p_expected_version: null })); });
