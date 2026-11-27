import { route, body, db } from '@/lib/api/http';
import { PlanUpdate, Uuid } from '@/lib/validation/schemas';
export const PATCH = route<{ id: string }>({ limit: 60 }, async ({ req, sb, ws, params }) => { const id = Uuid.parse(params.id); const b = await body(req, PlanUpdate); return db(await sb.rpc('upsert_campaign_plan', { p_ws: ws, p_id: id, p_patch: b.patch, p_expected_version: b.expectedVersion })); });
