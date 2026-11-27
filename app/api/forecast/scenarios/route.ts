import { route, body, db } from '@/lib/api/http';
import { ScenarioCreate } from '@/lib/validation/schemas';
import { listScenarios } from '@/lib/data/repo';
export const GET = route({}, async ({ sb, ws }) => listScenarios(sb, ws));
export const POST = route({ limit: 40 }, async ({ req, sb, ws }) => { const b = await body(req, ScenarioCreate); return db(await sb.from('scenarios').insert({ ...b, workspace_id: ws }).select().single()); });
