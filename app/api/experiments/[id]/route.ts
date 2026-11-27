import { route, body, db, HttpError } from '@/lib/api/http';
import { ExperimentUpdate, Uuid } from '@/lib/validation/schemas';
export const PATCH = route<{ id: string }>({ limit: 60 }, async ({ req, sb, ws, params }) => {
  const id = Uuid.parse(params.id); const { patch, expectedVersion } = await body(req, ExperimentUpdate);
  if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing to update');
  const rows = db<unknown[]>(await sb.from('experiments').update(patch).eq('id', id).eq('workspace_id', ws).eq('version', expectedVersion).is('deleted_at', null).select());
  if (!rows?.length) { const ex = db<unknown[]>(await sb.from('experiments').select('id').eq('id', id).eq('workspace_id', ws)); throw ex?.length ? new HttpError(409, 'version_conflict: experiment was changed elsewhere; reload and retry') : new HttpError(404, 'Experiment not found'); }
  return rows[0];
});
