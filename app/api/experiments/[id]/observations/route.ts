import { route, body, db } from '@/lib/api/http';
import { ObservationCreate, Uuid } from '@/lib/validation/schemas';
export const POST = route<{ id: string }>({ limit: 60 }, async ({ req, sb, ws, params }) => { const id = Uuid.parse(params.id); const b = await body(req, ObservationCreate); return db(await sb.from('experiment_observations').insert({ ...b, experiment_id: id, workspace_id: ws }).select().single()); });
