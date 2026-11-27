/* Reads the immutable workbook and writes data/source.json (+ import audit). Timestamps: naive Excel wall-clock -> explicit IST (+05:30). */
import ExcelJS from 'exceljs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dedupeById } from '../lib/metrics/normalize';
import type { Quarantined } from '../lib/metrics/types';

const FILE = process.argv[2] ?? 'source/Attendee Dataset.xlsx';
const pad = (n: number) => String(n).padStart(2, '0');
/** exceljs yields Dates whose UTC fields equal the cell's wall-clock; interpret that wall-clock as IST. */
function ist(v: unknown, dateOnly = false): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (!(v instanceof Date)) throw new Error(`Expected date, got ${typeof v}: ${String(v)}`);
  const d = `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  if (dateOnly) return d;
  return `${d}T${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}:${pad(v.getUTCSeconds())}+05:30`;
}
const txt = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
const int = (v: unknown, f: string) => { const n = Number(v); if (!Number.isInteger(n)) throw new Error(`Non-integer ${f}: ${String(v)}`); return n; };

async function main() {
  const buf = readFileSync(FILE); const sha256 = createHash('sha256').update(buf).digest('hex');
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const sheet = (name: string) => {
    const ws = wb.getWorksheet(name); if (!ws) throw new Error(`Missing sheet ${name}`);
    const head = (ws.getRow(1).values as unknown[]).slice(1).map(String);
    const rows: Record<string, unknown>[] = [];
    ws.eachRow((row, i) => { if (i === 1) return; const vals = (row.values as unknown[]).slice(1); if (vals.every((x) => x === null || x === undefined || x === '')) return;
      const o: Record<string, unknown> = {}; head.forEach((h, j) => { let x = vals[j]; if (x && typeof x === 'object' && !(x instanceof Date) && 'result' in (x as object)) x = (x as { result: unknown }).result; o[h] = x ?? null; }); rows.push(o); });
    return rows;
  };
  const raw: Record<string, number> = {}; const quarantined: Quarantined[] = []; const dupIgnored: Record<string, number> = {};
  const take = <T extends object>(table: string, key: keyof T & string, rows: T[]) => { raw[table] = rows.length; const r = dedupeById(table, key, rows); dupIgnored[table] = r.duplicatesIgnored; quarantined.push(...r.quarantined); return r.rows; };

  const ev = sheet('Event')[0]!;
  const event = { event_name: String(ev.event_name), history_start: ist(ev.history_start, true)!, history_end: ist(ev.history_end, true)!, event_starts_at: ist(ev.event_starts_at)!, event_ends_at: ist(ev.event_ends_at)!, timezone: String(ev.timezone), currency: String(ev.currency), fictional: ev.fictional === true || String(ev.fictional).toUpperCase() === 'TRUE' };
  if (event.timezone !== 'Asia/Kolkata') throw new Error(`Unexpected timezone ${event.timezone}`);
  const targets = sheet('Targets').map((r) => ({ effective_at: ist(r.effective_at)!, identified_external_people_goal: int(r.identified_external_people_goal, 'goal'), registration_goal: int(r.registration_goal, 'goal'), unique_external_visitors_goal: int(r.unique_external_visitors_goal, 'goal'), marketing_budget_inr: int(r.marketing_budget_inr, 'budget'), target_version: String(r.target_version) }));
  const campaigns = take('campaigns', 'campaign_id', sheet('Campaigns').map((r) => ({ campaign_id: String(r.campaign_id), campaign_name: String(r.campaign_name), channel: String(r.channel), target_audience: String(r.target_audience), objective: String(r.objective), owner_id: String(r.owner_id), owner_name: String(r.owner_name), created_at: ist(r.created_at)!, planned_start_at: ist(r.planned_start_at)!, planned_end_at: ist(r.planned_end_at)! })));
  const daily = take('campaign_daily', 'activity_id', sheet('Daily Marketing').map((r) => ({ activity_id: String(r.activity_id), campaign_id: String(r.campaign_id), owner_id: String(r.owner_id), campaign_name: String(r.campaign_name), owner_name: String(r.owner_name), activity_date: ist(r.activity_date, true)!, impressions: int(r.impressions, 'impressions'), clicks: int(r.clicks, 'clicks'), reported_reach: int(r.reported_reach, 'reach'), landing_page_sessions: int(r.landing_page_sessions, 'sessions'), registration_starts: int(r.registration_starts, 'starts'), marketing_spend_inr: int(r.marketing_spend_inr, 'spend'), platform: String(r.platform) })));
  const people = take('people', 'person_id', sheet('People').map((r) => ({ person_id: String(r.person_id), person_name: String(r.person_name), person_type: String(r.person_type), first_seen_at: ist(r.first_seen_at)!, first_touch_source: String(r.first_touch_source), first_campaign_id: txt(r.first_campaign_id), first_campaign_name: txt(r.first_campaign_name), owner_id: String(r.owner_id), owner_name: String(r.owner_name) })));
  const interactions = take('lead_interactions', 'interaction_id', sheet('Interest and Engagement').map((r) => ({ interaction_id: String(r.interaction_id), person_id: String(r.person_id), person_name: String(r.person_name), campaign_id: txt(r.campaign_id), campaign_name: txt(r.campaign_name), owner_id: String(r.owner_id), owner_name: String(r.owner_name), occurred_at: ist(r.occurred_at)!, event_type: String(r.event_type), detail: String(r.detail) })));
  const registrations = take('registrations', 'registration_id', sheet('Registrations').map((r) => ({ registration_id: String(r.registration_id), person_id: String(r.person_id), person_name: String(r.person_name), campaign_id: txt(r.campaign_id), campaign_name: txt(r.campaign_name), owner_id: String(r.owner_id), owner_name: String(r.owner_name), registered_at: ist(r.registered_at)! })));
  const history = take('registration_history', 'history_id', sheet('Registration History').map((r) => ({ history_id: String(r.history_id), registration_id: String(r.registration_id), person_id: String(r.person_id), person_name: String(r.person_name), campaign_id: txt(r.campaign_id), campaign_name: txt(r.campaign_name), owner_id: String(r.owner_id), owner_name: String(r.owner_name), effective_at: ist(r.effective_at)!, status: String(r.status) })));
  const checkins = take('checkins', 'event_id', sheet('Check-ins').map((r) => ({ event_id: String(r.event_id), person_id: String(r.person_id), person_name: String(r.person_name), registration_id: txt(r.registration_id), campaign_id: txt(r.campaign_id), campaign_name: txt(r.campaign_name), owner_id: String(r.owner_id), owner_name: String(r.owner_name), occurred_at: ist(r.occurred_at)!, result: String(r.result), verification: String(r.verification), source: String(r.source) })));

  // Referential integrity: fail loudly
  const pid = new Set(people.map((p) => p.person_id)), cid = new Set(campaigns.map((c) => c.campaign_id)), rid = new Set(registrations.map((r) => r.registration_id));
  const fk: string[] = [];
  const chk = (ok: boolean, m: string) => { if (!ok) fk.push(m); };
  for (const r of daily) chk(cid.has(r.campaign_id), `daily ${r.activity_id}: campaign`);
  for (const r of people) chk(!r.first_campaign_id || cid.has(r.first_campaign_id), `people ${r.person_id}: campaign`);
  for (const r of interactions) chk(pid.has(r.person_id) && (!r.campaign_id || cid.has(r.campaign_id)), `interaction ${r.interaction_id}`);
  for (const r of registrations) chk(pid.has(r.person_id), `registration ${r.registration_id}`);
  for (const r of history) chk(rid.has(r.registration_id) && pid.has(r.person_id), `history ${r.history_id}`);
  for (const r of checkins) chk(pid.has(r.person_id) && (!r.registration_id || rid.has(r.registration_id)), `checkin ${r.event_id}`);
  if (fk.length) throw new Error(`FK violations (${fk.length}): ${fk.slice(0, 5).join('; ')}`);

  const out = { event, targets, campaigns, daily, people, interactions, registrations, history, checkins };
  const audit = { source_file: FILE, sha256, rows_raw: raw, duplicates_ignored: dupIgnored, quarantined, rows_final: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Array.isArray(v) ? v.length : 1])) };
  mkdirSync('data', { recursive: true });
  writeFileSync('data/source.json', JSON.stringify(out)); writeFileSync('data/import-audit.json', JSON.stringify(audit, null, 2));
  console.log(JSON.stringify(audit, null, 2));
}
main().catch((e) => { console.error(e); process.exit(1); });
