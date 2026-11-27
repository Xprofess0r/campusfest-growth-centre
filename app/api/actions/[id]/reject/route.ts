import { route, db } from '@/lib/api/http';
import { Uuid } from '@/lib/validation/schemas';
export const POST = route<{ id: string }>({ limit: 30, key: 'actions' }, async ({ sb, ws, params }) => db(await sb.rpc('reject_action_proposal', { p_ws: ws, p_proposal_id: Uuid.parse(params.id) })));
