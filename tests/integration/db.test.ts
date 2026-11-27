import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { dbEnabled, setupDb, pool, asUser, sqlstate, runImport, U1, U2 } from './db';
import { computeKpis } from '@/lib/metrics/engine';
import { mergeOverlay, type OverlayRows } from '@/lib/data/overlay';
import type { SourceData } from '@/lib/metrics/types';
import { readFileSync } from 'node:fs';

const d = dbEnabled ? describe : describe.skip;
let ws1 = '', ws2 = '';
const snapshot = (uid = U1) => asUser(uid, async (q) => (await q('select public.get_source_snapshot() as s')).rows[0].s as SourceData);
const overlay = (ws: string, uid = U1): Promise<OverlayRows> => asUser(uid, async (q) => ({
  daily: (await q('select activity_id, campaign_id, activity_date::text, marketing_spend_inr from overlay_daily where workspace_id=$1', [ws])).rows,
  people: (await q('select person_id, first_seen_at, first_touch_source, first_campaign_id from overlay_people where workspace_id=$1', [ws])).rows,
  checkins: (await q('select event_id, person_id, registration_id, campaign_id, occurred_at, result, verification, source from overlay_checkins where workspace_id=$1', [ws])).rows }));
const demoKpis = async (ws: string, date = '2025-04-20', campaignId?: string) => computeKpis(mergeOverlay(await snapshot(), await overlay(ws)), { asOfDate: date, mode: 'demo', campaignId });
const plans = (ws: string, uid = U1) => asUser(uid, async (q) => (await q('select id, name, planned_budget_inr, version, source_campaign_id from campaign_plans where workspace_id=$1 and deleted_at is null order by source_campaign_id', [ws])).rows);
const planTotal = async (ws: string) => (await plans(ws)).reduce((a, r) => a + r.planned_budget_inr, 0);
const upsert = (ws: string, id: string | null, patch: object, v: number | null, uid = U1) => asUser(uid, (q) => q('select public.upsert_campaign_plan($1,$2,$3::jsonb,$4) as r', [ws, id, JSON.stringify(patch), v]));

d('Supabase-style SQL integration (local Postgres 16; auth stubbed)', () => {
  beforeAll(async () => { await setupDb(); ws1 = await asUser(U1, async (q) => (await q('select public.bootstrap_workspace() as w')).rows[0].w); ws2 = await asUser(U2, async (q) => (await q('select public.bootstrap_workspace() as w')).rows[0].w); });
  afterAll(async () => { await pool?.end(); });

  describe('import + snapshot (T01/T24)', () => {
    it('SQL snapshot round-trips through the engine to the audited baseline (IST formatting intact)', async () => {
      const r = computeKpis(await snapshot(), { asOfDate: '2025-04-20', mode: 'historical' });
      expect([r.counts.identifiedExternal, r.counts.registeredExternal, r.counts.registeredVerified, r.counts.unregisteredVerified, r.counts.verifiedExternal, r.spend.posted]).toEqual([3625, 2800, 1925, 125, 2050, 274000]);
      expect(computeKpis(await snapshot(), { asOfDate: '2025-04-12', mode: 'historical' }).counts.verifiedExternal).toBe(1430);
    });
    it('snapshot carries no person names or free-text details', async () => { const s = JSON.stringify(await snapshot()); expect(s).not.toMatch(/person_name|"detail"|Leena Kapoor/); });
    it('re-import is idempotent: zero new rows, no metric drift, no second audit row', async () => {
      const before = (await pool.query('select (select count(*) from source.people) p, (select count(*) from source.checkins) c, (select count(*) from source.import_audit) a')).rows[0];
      const ins = await runImport(JSON.parse(readFileSync('data/source.json', 'utf8')), JSON.parse(readFileSync('data/import-audit.json', 'utf8')));
      expect(Object.values(ins).every((n) => n === 0)).toBe(true);
      expect((await pool.query('select (select count(*) from source.people) p, (select count(*) from source.checkins) c, (select count(*) from source.import_audit) a')).rows[0]).toEqual(before);
      expect(Number(before.c)).toBe(3370);
    });
  });

  describe('workspace isolation + permissions (RLS)', () => {
    it('each user gets their own seeded workspace: 7 plans totalling 274000, 5 proposed experiments, 300000 plan budget', async () => {
      expect(ws1).not.toBe(ws2); expect((await plans(ws1)).length).toBe(7); expect(await planTotal(ws1)).toBe(274000);
      await asUser(U1, async (q) => { expect((await q('select count(*)::int n from experiments where workspace_id=$1', [ws1])).rows[0].n).toBe(5); expect((await q('select budget_inr from plan_targets where workspace_id=$1', [ws1])).rows[0].budget_inr).toBe(300000); });
    });
    it('bootstrap is idempotent', async () => { expect(await asUser(U1, async (q) => (await q('select public.bootstrap_workspace() as w')).rows[0].w)).toBe(ws1); });
    it("user B cannot read or write user A's rows", async () => {
      await asUser(U2, async (q) => { expect((await q('select count(*)::int n from campaign_plans where workspace_id=$1', [ws1])).rows[0].n).toBe(0); expect((await q('select count(*)::int n from audit_log where workspace_id=$1', [ws1])).rows[0].n).toBe(0); });
      expect((await sqlstate(asUser(U2, (q) => q(`insert into tasks (workspace_id, title) values ($1, 'x')`, [ws1]))))?.code).toBe('42501');
      expect((await sqlstate(upsert(ws1, null, { name: 'evil', planned_budget_inr: 1 }, null, U2)))?.code).toBe('PT403');
      expect((await sqlstate(asUser(U2, (q) => q(`select public.add_demo_spend($1,'SIM-abcd1','C01','2025-04-01',100)`, [ws1]))))?.code).toBe('PT403');
    });
    it('cannot attach a task to another workspace\'s plan (composite FK)', async () => {
      const foreign = (await plans(ws2, U2))[0].id;
      expect((await sqlstate(asUser(U1, (q) => q(`insert into tasks (workspace_id, title, campaign_plan_id) values ($1,'t',$2)`, [ws1, foreign]))))?.code).toBe('23503');
    });
    it('raw source tables and anonymous callers are blocked', async () => {
      expect((await sqlstate(asUser(U1, (q) => q('select * from source.people limit 1'))))?.code).toBe('42501');
      expect((await sqlstate(asUser(null, (q) => q('select public.get_source_snapshot()'), 'anon')))?.code).toBe('42501');
      expect((await sqlstate(asUser(U1, (q) => q(`select public.import_source_rows('people','[]')`))))?.code).toBe('42501');
    });
  });

  describe('T14/T17/T10 campaign plan budgets (transactional)', () => {
    it('T14 edit planned budget: plan total updates, historical spend unchanged', async () => {
      const p = (await plans(ws1)).find((x) => x.source_campaign_id === 'C03')!; const before = (await demoKpis(ws1)).spend.posted;
      await upsert(ws1, p.id, { planned_budget_inr: 60000 }, p.version);
      expect(await planTotal(ws1)).toBe(275000); expect((await demoKpis(ws1)).spend.posted).toBe(before); expect((await demoKpis(ws1)).spend.posted).toBe(274000);
      const after = (await plans(ws1)).find((x) => x.source_campaign_id === 'C03')!; expect(after.version).toBe(p.version + 1);
    });
    it('T17 over-ceiling and negative edits are rejected with no partial write', async () => {
      const p = (await plans(ws1)).find((x) => x.source_campaign_id === 'C01')!; const tot = await planTotal(ws1);
      expect((await sqlstate(upsert(ws1, p.id, { name: 'renamed-should-not-persist', planned_budget_inr: 999999 }, p.version)))?.message).toMatch(/over_budget_ceiling/);
      expect((await sqlstate(upsert(ws1, p.id, { planned_budget_inr: -5 }, p.version)))?.code).toBe('PT422');
      const now = (await plans(ws1)).find((x) => x.source_campaign_id === 'C01')!; expect([now.name, now.version, await planTotal(ws1)]).toEqual([p.name, p.version, tot]);
    });
    it('stale version is a 409 conflict', async () => { const p = (await plans(ws1)).find((x) => x.source_campaign_id === 'C02')!; expect((await sqlstate(upsert(ws1, p.id, { owner: 'X' }, p.version + 5)))?.code).toBe('PT409'); });
    it('concurrent edits cannot jointly exceed the ceiling (row-locked)', async () => {
      const ps = await plans(ws1); const a = ps.find((x) => x.source_campaign_id === 'C05')!, b = ps.find((x) => x.source_campaign_id === 'C06')!; const headroom = 300000 - (await planTotal(ws1));
      const each = Math.floor(headroom * 0.7);   // each fits alone, both together do not
      const res = await Promise.all([sqlstate(upsert(ws1, a.id, { planned_budget_inr: a.planned_budget_inr + each }, a.version)), sqlstate(upsert(ws1, b.id, { planned_budget_inr: b.planned_budget_inr + each }, b.version))]);
      expect(res.filter((r) => r === null).length).toBe(1); expect(await planTotal(ws1)).toBeLessThanOrEqual(300000);
    });
    it('T10 posted credit lowers spend; planned budget is separate and unchanged by ledger data', async () => {
      const t = await planTotal(ws1); const k = await demoKpis(ws1, '2025-04-18'); expect(k.spend.posted).toBe(274000); expect(k.spend.negativeCreditsInr).toBe(-6500); expect(await planTotal(ws1)).toBe(t);
    });
    it('plan targets cannot drop below planned total; soft-delete keeps the row and audit trail', async () => {
      expect((await sqlstate(asUser(U1, (q) => q(`select public.set_plan_targets($1,'{"budget_inr":1000}',1)`, [ws1]))))?.message).toMatch(/over_budget_ceiling/);
      const p = (await plans(ws1)).find((x) => x.source_campaign_id === 'C07')!; await upsert(ws1, p.id, { deleted: true }, p.version);
      expect((await plans(ws1)).length).toBe(6); expect((await pool.query('select count(*)::int n from campaign_plans where id=$1', [p.id])).rows[0].n).toBe(1);
      const a = (await pool.query(`select actor, before is not null b, after is not null a from audit_log where entity='campaign_plans' and entity_id=$1 order by id desc limit 1`, [p.id])).rows[0]; expect(a).toEqual({ actor: U1, b: true, a: true });
    });
  });

  describe('T15/T16 simulated demo overlay', () => {
    it('T15: +1000 spend on C03 -> demo spend 275000, C03 60000/175 = 342.86; source and historical mode unchanged', async () => {
      const srcBefore = (await pool.query('select sum(marketing_spend_inr)::int s, count(*)::int n from source.campaign_daily')).rows[0];
      await asUser(U1, (q) => q(`select public.add_demo_spend($1,'SIM-spend01','C03','2025-04-10',1000,'test')`, [ws1]));
      const k = await demoKpis(ws1); const c3 = k.campaigns.find((c) => c.campaignId === 'C03')!;
      expect(k.spend.posted).toBe(275000); expect([c3.spend, c3.verified]).toEqual([60000, 175]); expect(c3.costPerAttendee.value).toBeCloseTo(342.857, 3); expect(k.provenance.simulatedRecordsIncluded).toBeGreaterThan(0); expect(k.warnings.join()).toMatch(/simulated/);
      expect((await pool.query('select sum(marketing_spend_inr)::int s, count(*)::int n from source.campaign_daily')).rows[0]).toEqual(srcBefore);
      expect(computeKpis(await snapshot(), { asOfDate: '2025-04-20', mode: 'historical' }).spend.posted).toBe(274000);
      await asUser(U1, (q) => q(`select public.add_demo_spend($1,'SIM-spend01','C03','2025-04-10',1000)`, [ws1]));   // idempotent retry
      expect((await demoKpis(ws1)).spend.posted).toBe(275000);
      expect((await demoKpis(ws2)).spend.posted).toBe(274000);   // other workspace unaffected
    });
    it('T16: new verified walk-in -> 2051 total, 126 unregistered; duplicate attempt adds nothing; same-name new ID counts separately', async () => {
      await asUser(U1, (q) => q(`select public.add_demo_checkin($1,'SIM-walk01',null,'Asha Test','2025-04-12T12:00:00+05:30')`, [ws1]));
      let k = await demoKpis(ws1); expect([k.counts.verifiedExternal, k.counts.unregisteredVerified, k.counts.identifiedExternal]).toEqual([2051, 126, 3626]);
      await asUser(U1, (q) => q(`select public.add_demo_checkin($1,'SIM-walk01',null,'Asha Test','2025-04-12T12:00:00+05:30')`, [ws1]));
      k = await demoKpis(ws1); expect(k.counts.verifiedExternal).toBe(2051);
      await asUser(U1, (q) => q(`select public.add_demo_checkin($1,'SIM-walk02',null,'Asha Test','2025-04-12T12:05:00+05:30')`, [ws1]));
      expect((await demoKpis(ws1)).counts.verifiedExternal).toBe(2052);
      expect((await pool.query('select count(*)::int n from source.people')).rows[0].n).toBe(3685);
    });
    it('validation: bad campaign/date/amount/zero, outside event window, unknown or non-external person', async () => {
      const bad = (sql: string, p: unknown[]) => sqlstate(asUser(U1, (q) => q(sql, p)));
      expect((await bad(`select public.add_demo_spend($1,'SIM-bad001','C99','2025-04-10',100)`, [ws1]))?.code).toBe('PT422');
      expect((await bad(`select public.add_demo_spend($1,'SIM-bad002','C01','2026-01-01',100)`, [ws1]))?.code).toBe('PT422');
      expect((await bad(`select public.add_demo_spend($1,'SIM-bad003','C01','2025-04-10',0)`, [ws1]))?.code).toBe('PT422');
      expect((await bad(`select public.add_demo_spend($1,'notsim','C01','2025-04-10',5)`, [ws1]))?.code).toBe('PT422');
      expect((await bad(`select public.add_demo_checkin($1,'SIM-bad004',null,'X Y','2025-04-14T12:00:00+05:30')`, [ws1]))?.code).toBe('PT422');
      expect((await bad(`select public.add_demo_checkin($1,'SIM-bad005','NOPE',null,'2025-04-12T12:00:00+05:30')`, [ws1]))?.code).toBe('PT422');
      const internal = (await pool.query(`select person_id from source.people where person_type='staff' limit 1`)).rows[0].person_id;
      expect((await bad(`select public.add_demo_checkin($1,'SIM-bad006','${internal}',null,'2025-04-12T12:00:00+05:30')`, [ws1]))?.message).toMatch(/external/);
    });
  });

  describe('T18/T21 tasks and AI action proposals', () => {
    const propose = (uid = U1, ws = ws1, payload: object = { title: 'Test creator reallocation', priority: 'high', expectedOutcome: 'Lower CPA' }) =>
      asUser(uid, async (q) => ({ id: (await q('select (public.create_action_proposal($1,$2,$3::jsonb,30)).id as id', [ws, 'create_task', JSON.stringify(payload)])).rows[0].id as string }));
    const confirm = (id: string, key: string, uid = U1, ws = ws1) => asUser(uid, async (q) => (await q('select public.confirm_action_proposal($1,$2,$3) as r', [ws, id, key])).rows[0].r as { status: string; task_id?: string; already?: boolean });
    const taskCount = async (ws: string) => (await pool.query(`select count(*)::int n from tasks where workspace_id=$1 and created_via='copilot'`, [ws])).rows[0].n;

    it('proposal alone creates no task; reject leaves none', async () => {
      const n = await taskCount(ws1); const p = await propose(); expect(await taskCount(ws1)).toBe(n);
      const r = await asUser(U1, async (q) => (await q('select public.reject_action_proposal($1,$2) as r', [ws1, p.id])).rows[0].r); expect(r.status).toBe('rejected');
      expect((await confirm(p.id, 'key-after-reject')).status).toBe('rejected'); expect(await taskCount(ws1)).toBe(n);
    });
    it('confirm creates exactly one task; retry and different key are idempotent', async () => {
      const n = await taskCount(ws1); const p = await propose(); const a = await confirm(p.id, 'idem-key-001'); const b = await confirm(p.id, 'idem-key-001'); const c = await confirm(p.id, 'idem-key-002');
      expect([a.status, a.already, b.already, c.already]).toEqual(['confirmed', false, true, true]); expect(b.task_id).toBe(a.task_id); expect(c.task_id).toBe(a.task_id); expect(await taskCount(ws1)).toBe(n + 1);
      expect((await pool.query('select created_via, proposal_id from tasks where id=$1', [a.task_id])).rows[0]).toEqual({ created_via: 'copilot', proposal_id: p.id });
    });
    it('concurrent confirms still create one task', async () => {
      const n = await taskCount(ws1); const p = await propose(); const rs = await Promise.all([confirm(p.id, 'concurrent-1'), confirm(p.id, 'concurrent-2'), confirm(p.id, 'concurrent-3')]);
      expect(new Set(rs.map((r) => r.task_id)).size).toBe(1); expect(await taskCount(ws1)).toBe(n + 1);
    });
    it('expired proposals cannot be confirmed; other users and other workspaces are blocked', async () => {
      const n = await taskCount(ws1); const p = await propose(); await pool.query(`update action_proposals set expires_at = now() - interval '1 minute' where id=$1`, [p.id]);
      expect((await confirm(p.id, 'late-key-001')).status).toBe('expired'); expect(await taskCount(ws1)).toBe(n);
      const q2 = await propose(); expect((await sqlstate(confirm(q2.id, 'steal-key-1', U2, ws1)))?.code).toBe('PT403'); expect((await sqlstate(confirm(q2.id, 'steal-key-2', U2, ws2)))?.code).toBe('PT404');
      expect((await sqlstate(propose(U2, ws1)))?.code).toBe('PT403');
    });
    it('rejects invalid payloads and foreign-workspace references', async () => {
      expect((await sqlstate(propose(U1, ws1, { title: '', priority: 'high' })))?.code).toBe('PT422'); expect((await sqlstate(propose(U1, ws1, { title: 'x', priority: 'nuclear' })))?.code).toBe('PT422');
      expect((await sqlstate(propose(U1, ws1, { title: 'x', campaignPlanId: (await plans(ws2, U2))[0].id })))?.code).toBe('PT422');
    });
    it('T18 task CRUD persists with optimistic versioning; status change bumps version; cross-user update is a no-op', async () => {
      const id = await asUser(U1, async (q) => (await q(`insert into tasks (workspace_id,title,priority,owner) values ($1,'Manual task','low','Dev') returning id`, [ws1])).rows[0].id);
      await asUser(U1, (q) => q(`update tasks set status='in_progress' where id=$1 and version=1`, [id]));
      expect((await pool.query('select status, version from tasks where id=$1', [id])).rows[0]).toEqual({ status: 'in_progress', version: 2 });
      expect((await asUser(U1, (q) => q(`update tasks set status='done' where id=$1 and version=1`, [id]))).rowCount).toBe(0);
      expect((await asUser(U2, (q) => q(`update tasks set status='done' where id=$1`, [id]))).rowCount).toBe(0);
      expect((await sqlstate(asUser(U1, (q) => q(`update tasks set workspace_id=$2 where id=$1`, [id, ws2]))))?.code).toBeDefined();
    });
  });

  describe('demo reset', () => {
    it('requires RESET and owner; restores seeded state, clears overlay', async () => {
      expect((await sqlstate(asUser(U1, (q) => q(`select public.reset_demo_workspace($1,'nope')`, [ws1]))))?.code).toBe('PT422');
      expect((await sqlstate(asUser(U2, (q) => q(`select public.reset_demo_workspace($1,'RESET')`, [ws1]))))?.code).toBe('PT403');
      await asUser(U1, (q) => q(`select public.reset_demo_workspace($1,'RESET')`, [ws1]));
      expect((await demoKpis(ws1)).spend.posted).toBe(274000); expect((await plans(ws1)).length).toBe(7); expect(await planTotal(ws1)).toBe(274000);
      expect((await pool.query('select count(*)::int n from tasks where workspace_id=$1', [ws1])).rows[0].n).toBe(0);
    });
  });
});
