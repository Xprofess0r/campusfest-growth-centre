import { route, body, db } from '@/lib/api/http';
import { TargetsPatch } from '@/lib/validation/schemas';
export const PATCH = route({ limit: 30 }, async ({ req, sb, ws }) => { const b = await body(req, TargetsPatch); return db(await sb.rpc('set_plan_targets', { p_ws: ws, p_patch: b.patch, p_expected_version: b.expectedVersion })); });
