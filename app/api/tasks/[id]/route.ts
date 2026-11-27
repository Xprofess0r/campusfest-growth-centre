import { route, body, db, HttpError } from '@/lib/api/http';
import { TaskUpdate, Uuid } from '@/lib/validation/schemas';
export const PATCH = route<{ id: string }>({ limit: 120 }, async ({ req, sb, ws, params }) => {
  const id = Uuid.parse(params.id); const { patch, expectedVersion } = await body(req, TaskUpdate); const { deleted, ...rest } = patch;
  const upd = { ...rest, ...(deleted ? { deleted_at: new Date().toISOString() } : {}) };
  if (!Object.keys(upd).length) throw new HttpError(400, 'Nothing to update');
  const rows = db<unknown[]>(await sb.from('tasks').update(upd).eq('id', id).eq('workspace_id', ws).eq('version', expectedVersion).is('deleted_at', null).select());
  if (!rows?.length) { const ex = db<unknown[]>(await sb.from('tasks').select('id').eq('id', id).eq('workspace_id', ws).is('deleted_at', null)); throw ex?.length ? new HttpError(409, 'version_conflict: task was changed elsewhere; reload and retry') : new HttpError(404, 'Task not found'); }
  return rows[0];
});
