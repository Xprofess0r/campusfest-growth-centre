import type { SourceData } from '@/lib/metrics/types';
export type RpcCaller = (fn: string, args: Record<string, unknown>) => Promise<unknown>;
const MAP: [string, keyof SourceData][] = [['event', 'event'], ['targets', 'targets'], ['campaigns', 'campaigns'], ['campaign_daily', 'daily'], ['people', 'people'], ['lead_interactions', 'interactions'], ['registrations', 'registrations'], ['registration_history', 'history'], ['checkins', 'checkins']];
/** FK order. Idempotent: re-running inserts nothing new (ON CONFLICT DO NOTHING in public.import_source_rows). */
export async function importSource(call: RpcCaller, data: SourceData, audit: unknown, chunk = 1000): Promise<Record<string, number>> {
  const inserted: Record<string, number> = {};
  for (const [table, key] of MAP) {
    const v = data[key]; const rows = (Array.isArray(v) ? v : [v]) as unknown[]; let n = 0;
    for (let i = 0; i < rows.length; i += chunk) n += Number(await call('import_source_rows', { p_table: table, p_rows: rows.slice(i, i + chunk) }));
    inserted[table] = n;
  }
  const total = Object.values(inserted).reduce((a, b) => a + b, 0);
  if (total > 0) await call('record_import_audit', { p_audit: audit });   // audit only when something was actually imported
  return inserted;
}
