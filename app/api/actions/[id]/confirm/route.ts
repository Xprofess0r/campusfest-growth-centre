import { route, body, db, HttpError } from '@/lib/api/http';
import { ConfirmBody, Uuid } from '@/lib/validation/schemas';
export const POST = route<{ id: string }>({ limit: 30, key: 'actions' }, async ({ req, sb, ws, params }) => {
  const id = Uuid.parse(params.id); const b = await body(req, ConfirmBody);
  const r = db<{ status: string; task_id?: string; already?: boolean }>(await sb.rpc('confirm_action_proposal', { p_ws: ws, p_proposal_id: id, p_key: b.idempotencyKey }));
  if (r.status === 'expired') throw new HttpError(410, 'This proposal expired. Ask the copilot to propose it again.');
  if (r.status === 'rejected') throw new HttpError(409, 'This proposal was rejected.');
  return { status: r.status, taskId: r.task_id, alreadyConfirmed: !!r.already };
});
