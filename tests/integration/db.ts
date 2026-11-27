import pg from 'pg';
import { readFileSync, readdirSync } from 'node:fs';
import { importSource } from '@/lib/db/importer';

export const URL_BASE = process.env.TEST_DATABASE_URL; // e.g. postgres://postgres@localhost:5433  (no db name)
export const dbEnabled = !!URL_BASE;
export const DB = 'cf_test';
export let pool: pg.Pool;

export async function setupDb() {
  const admin = new pg.Client({ connectionString: `${URL_BASE}/postgres` }); await admin.connect();
  await admin.query(`drop database if exists ${DB} with (force)`); await admin.query(`create database ${DB}`); await admin.end();
  pool = new pg.Pool({ connectionString: `${URL_BASE}/${DB}`, max: 8 });
  await pool.query(readFileSync('tests/integration/supabase_stub.sql', 'utf8'));
  for (const f of readdirSync('supabase/migrations').sort()) await pool.query(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  const data = JSON.parse(readFileSync('data/source.json', 'utf8')), audit = JSON.parse(readFileSync('data/import-audit.json', 'utf8'));
  await runImport(data, audit);
}
export async function runImport(data: unknown, audit: unknown) {
  return importSource(async (fn, args) => {
    const c = await pool.connect();
    try { await c.query('begin'); await c.query('set local role service_role');
      const keys = Object.keys(args); const r = await c.query(`select public.${fn}(${keys.map((k, i) => (k === 'p_rows' || k === 'p_audit' ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',')}) as r`, keys.map((k) => (typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k])));
      await c.query('commit'); return r.rows[0].r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  }, data as never, audit);
}
/** Run fn inside a transaction as an authenticated Supabase-like user (RLS applies). Commits on success, rolls back on error. */
export async function asUser<T>(uid: string | null, fn: (q: (sql: string, p?: unknown[]) => Promise<pg.QueryResult>) => Promise<T>, role: 'authenticated' | 'anon' = 'authenticated'): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('begin'); await c.query(`set local role ${role}`); if (uid) await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    const out = await fn((sql, p) => c.query(sql, p)); await c.query('commit'); return out;
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
export const sqlstate = async (p: Promise<unknown>): Promise<{ code?: string; message: string } | null> => { try { await p; return null; } catch (e) { const x = e as { code?: string; message: string }; return { code: x.code, message: x.message }; } };
export const U1 = '11111111-1111-1111-1111-111111111111', U2 = '22222222-2222-2222-2222-222222222222';
