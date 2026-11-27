/* Imports data/source.json into Supabase via service-role RPCs. Server-only; the web app never uses the service-role key. Idempotent. */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { importSource } from '../lib/db/importer';
async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see .env.example). Run `npm run export:source` first.');
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const data = JSON.parse(readFileSync('data/source.json', 'utf8')); const audit = JSON.parse(readFileSync('data/import-audit.json', 'utf8'));
  const res = await importSource(async (fn, args) => { const { data: d, error } = await sb.rpc(fn, args); if (error) throw new Error(`${fn}: ${error.message}`); return d; }, data, audit);
  console.log('Inserted rows per table (0 everywhere = already imported):', res);
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
