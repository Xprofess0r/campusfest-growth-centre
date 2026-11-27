-- Atomic operations. Custom SQLSTATEs PTnnn map to HTTP status in PostgREST (PT403, PT404, PT409, PT422).

create or replace function public.seed_workspace(p_ws uuid) returns void language plpgsql security definer set search_path = public, source as $$
begin
  insert into public.plan_targets (workspace_id, audience_goal, registration_goal, attendee_goal, budget_inr)
    select p_ws, identified_external_people_goal, registration_goal, unique_external_visitors_goal, marketing_budget_inr from source.targets order by effective_at desc limit 1;
  -- Plans seeded from the 7 historical campaigns; planned budget starts at historical posted spend (editable; historical spend itself is never touched).
  insert into public.campaign_plans (workspace_id, source_campaign_id, name, channel, target_audience, objective, owner, status, planned_budget_inr, start_date, end_date)
    select p_ws, c.campaign_id, c.campaign_name, c.channel, c.target_audience, c.objective, c.owner_name, 'active',
           coalesce((select sum(d.marketing_spend_inr) from source.campaign_daily d where d.campaign_id = c.campaign_id), 0)::int,
           (c.planned_start_at at time zone 'Asia/Kolkata')::date, (c.planned_end_at at time zone 'Asia/Kolkata')::date from source.campaigns c order by c.campaign_id;
  -- Five PROPOSED experiments (docs/GROWTH_STRATEGY.md). Hypotheses and thresholds are proposals; no outcomes are seeded.
  insert into public.experiments (workspace_id, name, hypothesis, primary_metric, threshold_value, threshold_unit, control_n, treatment_n, planned_budget, owner, guardrails) values
   (p_ws,'College Takeover','A 14-day concentrated pilot in 5 colleges lifts verified attendance vs matched non-pilot colleges.','verified_attendee_cpa_inr',120,'INR_max',null,null,10000,'Partnerships','["opt-outs","duplicate people","budget","capacity","spillover to matched colleges"]'),
   (p_ws,'Bring Your Friends','An incentive for registrants to invite friends raises incremental verified attendees at acceptable cost.','incremental_attendee_cpa_inr',100,'INR_max',250,250,8000,'Growth','["fraud","duplicate people","opt-outs","budget"]'),
   (p_ws,'Registration Rescue','Continuation links to eligible incomplete registrants (opted-out excluded; consent must be established) lift completion.','registration_completion_relative_lift',10,'percent_min',null,null,3000,'CRM/Product','["opt-outs","consent","budget"]'),
   (p_ws,'Show-Up Engine','Enhanced reminders, confirmations and logistics lift show-up vs standard reminders.','showup_lift_pp',5,'pp_min',500,500,4000,'CRM/Ops','["opt-outs","capacity","budget"]'),
   (p_ws,'Performance Marketing','Comparable-audience creative/budget test reduces CPA without material volume loss.','cpa_reduction_percent',20,'percent_min',null,null,5000,'Performance','["material volume loss (proposed >10%)","budget","fraud"]');
end $$;

create or replace function public.bootstrap_workspace() returns uuid language plpgsql security definer set search_path = public, source as $$
declare v_ws uuid; begin
  if auth.uid() is null then raise exception 'unauthenticated' using errcode = 'PT401'; end if;
  select workspace_id into v_ws from public.memberships where user_id = auth.uid() and role = 'owner' order by workspace_id limit 1;
  if v_ws is not null then return v_ws; end if;
  insert into public.workspaces (name, owner_user_id) values ('Demo workspace', auth.uid()) returning id into v_ws;
  insert into public.memberships (workspace_id, user_id, role) values (v_ws, auth.uid(), 'owner');
  perform public.seed_workspace(v_ws); return v_ws;
end $$;

create or replace function public.upsert_campaign_plan(p_ws uuid, p_id uuid, p_patch jsonb, p_expected_version int) returns public.campaign_plans
language plpgsql security definer set search_path = public, source as $$
declare v public.campaign_plans; v_ceiling int; v_others bigint; v_budget int; begin
  if not public.can_write(p_ws) then raise exception 'forbidden' using errcode = 'PT403'; end if;
  perform 1 from public.workspaces where id = p_ws for update;                         -- serialize budget edits per workspace
  select budget_inr into v_ceiling from public.plan_targets where workspace_id = p_ws order by effective_at desc, created_at desc limit 1;
  if p_id is null then
    v_budget := coalesce((p_patch->>'planned_budget_inr')::int, 0);
    select coalesce(sum(planned_budget_inr),0) into v_others from public.campaign_plans where workspace_id = p_ws and deleted_at is null;
    if v_budget < 0 then raise exception 'planned budget cannot be negative' using errcode = 'PT422'; end if;
    if v_ceiling is not null and v_others + v_budget > v_ceiling then raise exception 'over_budget_ceiling: plans total % exceeds approved plan budget %', v_others + v_budget, v_ceiling using errcode = 'PT422'; end if;
    insert into public.campaign_plans (workspace_id, name, channel, target_audience, objective, owner, status, planned_budget_inr, start_date, end_date)
      values (p_ws, p_patch->>'name', p_patch->>'channel', p_patch->>'target_audience', p_patch->>'objective', p_patch->>'owner', coalesce(p_patch->>'status','planned'), v_budget,
              nullif(p_patch->>'start_date','')::date, nullif(p_patch->>'end_date','')::date) returning * into v;
    update public.workspaces set data_version = data_version + 1 where id = p_ws; return v;
  end if;
  select * into v from public.campaign_plans where id = p_id and workspace_id = p_ws and deleted_at is null for update;
  if not found then raise exception 'plan not found' using errcode = 'PT404'; end if;
  if p_expected_version is distinct from v.version then raise exception 'version_conflict: plan is at version %', v.version using errcode = 'PT409'; end if;
  v_budget := case when p_patch ? 'planned_budget_inr' then (p_patch->>'planned_budget_inr')::int else v.planned_budget_inr end;
  if v_budget < 0 then raise exception 'planned budget cannot be negative' using errcode = 'PT422'; end if;
  if not coalesce((p_patch->>'deleted')::boolean, false) then
    select coalesce(sum(planned_budget_inr),0) into v_others from public.campaign_plans where workspace_id = p_ws and deleted_at is null and id <> p_id;
    if v_ceiling is not null and v_others + v_budget > v_ceiling then raise exception 'over_budget_ceiling: plans total % exceeds approved plan budget %', v_others + v_budget, v_ceiling using errcode = 'PT422'; end if;
  end if;
  update public.campaign_plans set
    name = coalesce(p_patch->>'name', name), channel = case when p_patch ? 'channel' then p_patch->>'channel' else channel end,
    target_audience = case when p_patch ? 'target_audience' then p_patch->>'target_audience' else target_audience end, objective = case when p_patch ? 'objective' then p_patch->>'objective' else objective end,
    owner = case when p_patch ? 'owner' then p_patch->>'owner' else owner end, status = coalesce(p_patch->>'status', status), planned_budget_inr = v_budget,
    start_date = case when p_patch ? 'start_date' then nullif(p_patch->>'start_date','')::date else start_date end, end_date = case when p_patch ? 'end_date' then nullif(p_patch->>'end_date','')::date else end_date end,
    deleted_at = case when coalesce((p_patch->>'deleted')::boolean,false) then now() else deleted_at end
  where id = p_id returning * into v;
  update public.workspaces set data_version = data_version + 1 where id = p_ws; return v;
end $$;

create or replace function public.set_plan_targets(p_ws uuid, p_patch jsonb, p_expected_version int) returns public.plan_targets language plpgsql security definer set search_path = public as $$
declare cur public.plan_targets; v public.plan_targets; v_sum bigint; v_budget int; begin
  if not public.can_write(p_ws) then raise exception 'forbidden' using errcode = 'PT403'; end if;
  perform 1 from public.workspaces where id = p_ws for update;
  select * into cur from public.plan_targets where workspace_id = p_ws order by effective_at desc, created_at desc limit 1;
  if cur.id is not null and p_expected_version is distinct from cur.version then raise exception 'version_conflict: targets are at version %', cur.version using errcode = 'PT409'; end if;
  v_budget := coalesce((p_patch->>'budget_inr')::int, cur.budget_inr);
  select coalesce(sum(planned_budget_inr),0) into v_sum from public.campaign_plans where workspace_id = p_ws and deleted_at is null;
  if v_budget < v_sum then raise exception 'over_budget_ceiling: approved plan budget % is below planned total %', v_budget, v_sum using errcode = 'PT422'; end if;
  insert into public.plan_targets (workspace_id, audience_goal, registration_goal, attendee_goal, budget_inr, capacity, version)
    values (p_ws, coalesce((p_patch->>'audience_goal')::int, cur.audience_goal), coalesce((p_patch->>'registration_goal')::int, cur.registration_goal), coalesce((p_patch->>'attendee_goal')::int, cur.attendee_goal), v_budget,
            case when p_patch ? 'capacity' then nullif(p_patch->>'capacity','')::int else cur.capacity end, coalesce(cur.version,0) + 1) returning * into v;
  update public.workspaces set data_version = data_version + 1 where id = p_ws; return v;
end $$;

-- ===== Demo overlay (simulated records; source never mutated) =====
create or replace function public.add_demo_spend(p_ws uuid, p_activity_id text, p_campaign text, p_date date, p_amount int, p_note text default null) returns public.overlay_daily
language plpgsql security definer set search_path = public, source as $$
declare v public.overlay_daily; v_e source.event; begin
  if not public.can_write(p_ws) then raise exception 'forbidden' using errcode = 'PT403'; end if;
  select * into v_e from source.event;
  if not exists (select 1 from source.campaigns where campaign_id = p_campaign) then raise exception 'unknown campaign' using errcode = 'PT422'; end if;
  if p_date < v_e.history_start or p_date > v_e.history_end then raise exception 'date outside source range % to %', v_e.history_start, v_e.history_end using errcode = 'PT422'; end if;
  if p_amount is null or p_amount = 0 or abs(p_amount) > 10000000 then raise exception 'amount must be a non-zero whole INR (negative = credit)' using errcode = 'PT422'; end if;
  if p_activity_id !~ '^SIM-[A-Za-z0-9_-]{4,64}$' then raise exception 'activity id must look like SIM-xxxx' using errcode = 'PT422'; end if;
  insert into public.overlay_daily (workspace_id, activity_id, campaign_id, activity_date, marketing_spend_inr, note, created_by) values (p_ws, p_activity_id, p_campaign, p_date, p_amount, p_note, auth.uid())
    on conflict (workspace_id, activity_id) do nothing returning * into v;
  if v.activity_id is null then select * into v from public.overlay_daily where workspace_id = p_ws and activity_id = p_activity_id; end if;
  update public.workspaces set data_version = data_version + 1 where id = p_ws; return v;
end $$;

create or replace function public.add_demo_checkin(p_ws uuid, p_event_id text, p_person_id text, p_new_person_name text, p_occurred_at timestamptz) returns public.overlay_checkins
language plpgsql security definer set search_path = public, source as $$
declare v public.overlay_checkins; v_e source.event; v_pid text := p_person_id; v_camp text; v_type text; begin
  if not public.can_write(p_ws) then raise exception 'forbidden' using errcode = 'PT403'; end if;
  select * into v_e from source.event;
  if p_event_id !~ '^SIM-[A-Za-z0-9_-]{4,64}$' then raise exception 'event id must look like SIM-xxxx' using errcode = 'PT422'; end if;
  if p_occurred_at < v_e.event_starts_at or p_occurred_at > v_e.event_ends_at then raise exception 'check-in must be within the event window' using errcode = 'PT422'; end if;
  if (p_person_id is null) = (p_new_person_name is null) then raise exception 'provide exactly one of person_id or new walk-in name' using errcode = 'PT422'; end if;
  if p_person_id is not null then
    select person_type, first_campaign_id into v_type, v_camp from source.people where person_id = p_person_id;
    if not found then select person_type, first_campaign_id into v_type, v_camp from public.overlay_people where workspace_id = p_ws and person_id = p_person_id; end if;
    if v_type is null then raise exception 'unknown person_id' using errcode = 'PT422'; end if;
    if v_type <> 'external' then raise exception 'only external people can be verified attendees' using errcode = 'PT422'; end if;
  else
    if length(trim(p_new_person_name)) not between 1 and 120 then raise exception 'invalid name' using errcode = 'PT422'; end if;
    v_pid := 'SIM-W-' || substr(md5(p_ws::text || p_event_id), 1, 10);   -- deterministic => a retried request cannot create a second person
    insert into public.overlay_people (workspace_id, person_id, person_name, first_seen_at) values (p_ws, v_pid, trim(p_new_person_name), p_occurred_at) on conflict do nothing;
  end if;
  insert into public.overlay_checkins (workspace_id, event_id, person_id, campaign_id, occurred_at, created_by) values (p_ws, p_event_id, v_pid, v_camp, p_occurred_at, auth.uid()) on conflict (workspace_id, event_id) do nothing returning * into v;
  if v.event_id is null then select * into v from public.overlay_checkins where workspace_id = p_ws and event_id = p_event_id; end if;
  update public.workspaces set data_version = data_version + 1 where id = p_ws; return v;
end $$;

-- ===== AI action proposals: model can only create a pending proposal; a human confirms =====
create or replace function public.create_action_proposal(p_ws uuid, p_type text, p_payload jsonb, p_ttl_minutes int default 30) returns public.action_proposals
language plpgsql security definer set search_path = public as $$
declare v public.action_proposals; begin
  if not public.can_write(p_ws) then raise exception 'forbidden' using errcode = 'PT403'; end if;
  if p_type <> 'create_task' then raise exception 'unsupported proposal type' using errcode = 'PT422'; end if;
  if coalesce(length(trim(p_payload->>'title')),0) not between 1 and 200 then raise exception 'invalid title' using errcode = 'PT422'; end if;
  if coalesce(p_payload->>'priority','medium') not in ('low','medium','high','urgent') then raise exception 'invalid priority' using errcode = 'PT422'; end if;
  if p_payload->>'campaignPlanId' is not null and not exists (select 1 from public.campaign_plans where id = (p_payload->>'campaignPlanId')::uuid and workspace_id = p_ws and deleted_at is null) then raise exception 'campaign plan not in this workspace' using errcode = 'PT422'; end if;
  if p_payload->>'experimentId' is not null and not exists (select 1 from public.experiments where id = (p_payload->>'experimentId')::uuid and workspace_id = p_ws and deleted_at is null) then raise exception 'experiment not in this workspace' using errcode = 'PT422'; end if;
  insert into public.action_proposals (workspace_id, user_id, type, validated_payload, expires_at) values (p_ws, auth.uid(), p_type, p_payload, now() + make_interval(mins => greatest(1, least(p_ttl_minutes, 1440)))) returning * into v;
  return v;
end $$;

create or replace function public.confirm_action_proposal(p_ws uuid, p_proposal_id uuid, p_key text) returns jsonb language plpgsql security definer set search_path = public as $$
declare pr public.action_proposals; v_task uuid; v_pl jsonb; begin
  if not public.can_write(p_ws) then raise exception 'forbidden' using errcode = 'PT403'; end if;
  if coalesce(length(p_key),0) < 8 then raise exception 'idempotency key required' using errcode = 'PT422'; end if;
  select * into pr from public.action_proposals where id = p_proposal_id and workspace_id = p_ws for update;     -- row lock serializes concurrent confirms
  if not found then raise exception 'proposal not found' using errcode = 'PT404'; end if;
  if pr.user_id <> auth.uid() then raise exception 'proposal belongs to another user' using errcode = 'PT403'; end if;
  if pr.status = 'confirmed' then return jsonb_build_object('status','confirmed','task_id',pr.executed_task_id,'already',true); end if;
  if pr.status in ('rejected','expired') then return jsonb_build_object('status',pr.status); end if;
  if pr.expires_at < now() then update public.action_proposals set status = 'expired', decided_at = now() where id = pr.id; return jsonb_build_object('status','expired'); end if;
  v_pl := pr.validated_payload;
  if v_pl->>'campaignPlanId' is not null and not exists (select 1 from public.campaign_plans where id = (v_pl->>'campaignPlanId')::uuid and workspace_id = p_ws and deleted_at is null) then raise exception 'referenced campaign plan no longer exists' using errcode = 'PT409'; end if;
  if v_pl->>'experimentId' is not null and not exists (select 1 from public.experiments where id = (v_pl->>'experimentId')::uuid and workspace_id = p_ws and deleted_at is null) then raise exception 'referenced experiment no longer exists' using errcode = 'PT409'; end if;
  insert into public.tasks (workspace_id, campaign_plan_id, experiment_id, title, description, owner, priority, due_date, expected_outcome, created_by, created_via, proposal_id)
    values (p_ws, nullif(v_pl->>'campaignPlanId','')::uuid, nullif(v_pl->>'experimentId','')::uuid, v_pl->>'title', v_pl->>'description', v_pl->>'owner', coalesce(v_pl->>'priority','medium'), nullif(v_pl->>'dueDate','')::date, v_pl->>'expectedOutcome', auth.uid(), 'copilot', pr.id) returning id into v_task;
  update public.action_proposals set status = 'confirmed', executed_task_id = v_task, confirm_key = p_key, decided_at = now() where id = pr.id;
  return jsonb_build_object('status','confirmed','task_id',v_task,'already',false);
end $$;

create or replace function public.reject_action_proposal(p_ws uuid, p_proposal_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare pr public.action_proposals; begin
  if not public.can_write(p_ws) then raise exception 'forbidden' using errcode = 'PT403'; end if;
  select * into pr from public.action_proposals where id = p_proposal_id and workspace_id = p_ws for update;
  if not found then raise exception 'proposal not found' using errcode = 'PT404'; end if;
  if pr.user_id <> auth.uid() then raise exception 'proposal belongs to another user' using errcode = 'PT403'; end if;
  if pr.status = 'pending' then update public.action_proposals set status = 'rejected', decided_at = now() where id = pr.id; return jsonb_build_object('status','rejected'); end if;
  return jsonb_build_object('status', pr.status, 'task_id', pr.executed_task_id);
end $$;

create or replace function public.reset_demo_workspace(p_ws uuid, p_confirm text) returns void language plpgsql security definer set search_path = public, source as $$
begin
  if p_confirm <> 'RESET' then raise exception 'confirmation text must be RESET' using errcode = 'PT422'; end if;
  if not exists (select 1 from public.memberships where workspace_id = p_ws and user_id = auth.uid() and role = 'owner') then raise exception 'only the workspace owner can reset' using errcode = 'PT403'; end if;
  perform 1 from public.workspaces where id = p_ws for update;
  delete from public.chat_threads where workspace_id = p_ws; delete from public.action_proposals where workspace_id = p_ws; delete from public.tasks where workspace_id = p_ws;
  delete from public.experiments where workspace_id = p_ws; delete from public.scenarios where workspace_id = p_ws; delete from public.campaign_plans where workspace_id = p_ws;
  delete from public.plan_targets where workspace_id = p_ws; delete from public.overlay_checkins where workspace_id = p_ws; delete from public.overlay_people where workspace_id = p_ws; delete from public.overlay_daily where workspace_id = p_ws;
  perform public.seed_workspace(p_ws);
  insert into public.audit_log (workspace_id, actor, entity, entity_id, action) values (p_ws, auth.uid(), 'workspace', p_ws::text, 'reset');
  update public.workspaces set data_version = data_version + 1 where id = p_ws;
end $$;

-- ===== Read path for analytics: minimal columns, NO person names/detail text; execute only for authenticated =====
create or replace function public.get_source_snapshot() returns jsonb language plpgsql stable security definer set search_path = source, public as $$
declare f text := 'YYYY-MM-DD"T"HH24:MI:SS"+05:30"'; begin
  if auth.uid() is null then raise exception 'unauthenticated' using errcode = 'PT401'; end if;
  return jsonb_build_object(
   'event', (select jsonb_build_object('event_name',event_name,'history_start',history_start::text,'history_end',history_end::text,'event_starts_at',to_char(event_starts_at at time zone 'Asia/Kolkata',f),'event_ends_at',to_char(event_ends_at at time zone 'Asia/Kolkata',f),'timezone',timezone,'currency',currency) from event),
   'targets', (select coalesce(jsonb_agg(jsonb_build_object('effective_at',to_char(effective_at at time zone 'Asia/Kolkata',f),'identified_external_people_goal',identified_external_people_goal,'registration_goal',registration_goal,'unique_external_visitors_goal',unique_external_visitors_goal,'marketing_budget_inr',marketing_budget_inr,'target_version',target_version) order by effective_at),'[]') from targets),
   'campaigns', (select coalesce(jsonb_agg(jsonb_build_object('campaign_id',campaign_id,'campaign_name',campaign_name,'channel',channel,'target_audience',target_audience,'objective',objective,'owner_id',owner_id,'owner_name',owner_name,'created_at',to_char(created_at at time zone 'Asia/Kolkata',f),'planned_start_at',to_char(planned_start_at at time zone 'Asia/Kolkata',f),'planned_end_at',to_char(planned_end_at at time zone 'Asia/Kolkata',f)) order by campaign_id),'[]') from campaigns),
   'daily', (select coalesce(jsonb_agg(jsonb_build_object('activity_id',activity_id,'campaign_id',campaign_id,'activity_date',activity_date::text,'impressions',impressions,'clicks',clicks,'reported_reach',reported_reach,'landing_page_sessions',landing_page_sessions,'registration_starts',registration_starts,'marketing_spend_inr',marketing_spend_inr,'platform',platform)),'[]') from campaign_daily),
   'people', (select coalesce(jsonb_agg(jsonb_build_object('person_id',person_id,'person_type',person_type,'first_seen_at',to_char(first_seen_at at time zone 'Asia/Kolkata',f),'first_touch_source',first_touch_source,'first_campaign_id',first_campaign_id)),'[]') from people),
   'interactions', (select coalesce(jsonb_agg(jsonb_build_object('interaction_id',interaction_id,'person_id',person_id,'campaign_id',campaign_id,'occurred_at',to_char(occurred_at at time zone 'Asia/Kolkata',f),'event_type',event_type)),'[]') from lead_interactions),
   'registrations', (select coalesce(jsonb_agg(jsonb_build_object('registration_id',registration_id,'person_id',person_id,'campaign_id',campaign_id,'registered_at',to_char(registered_at at time zone 'Asia/Kolkata',f))),'[]') from registrations),
   'history', (select coalesce(jsonb_agg(jsonb_build_object('history_id',history_id,'registration_id',registration_id,'person_id',person_id,'campaign_id',campaign_id,'effective_at',to_char(effective_at at time zone 'Asia/Kolkata',f),'status',status)),'[]') from registration_history),
   'checkins', (select coalesce(jsonb_agg(jsonb_build_object('event_id',event_id,'person_id',person_id,'registration_id',registration_id,'campaign_id',campaign_id,'occurred_at',to_char(occurred_at at time zone 'Asia/Kolkata',f),'result',result,'verification',verification,'source',source)),'[]') from checkins));
end $$;
create or replace function public.get_source_audit() returns jsonb language sql stable security definer set search_path = source as
$$ select coalesce((select to_jsonb(a) - 'id' from source.import_audit a order by id desc limit 1), '{}'::jsonb) $$;

-- ===== Importer RPCs: service_role only. Idempotent (ON CONFLICT DO NOTHING). =====
create or replace function public.import_source_rows(p_table text, p_rows jsonb) returns int language plpgsql security definer set search_path = source, public as $$
declare n int; begin
  if p_table not in ('event','targets','campaigns','campaign_daily','people','lead_interactions','registrations','registration_history','checkins') then raise exception 'unknown source table %', p_table; end if;
  if p_table = 'event' then p_rows := (select coalesce(jsonb_agg('{"fictional":true}'::jsonb || r || '{"event_id":1}'::jsonb), '[]') from jsonb_array_elements(p_rows) r); end if;   -- populate_recordset ignores column defaults
  execute format('insert into source.%I select * from jsonb_populate_recordset(null::source.%I, $1) on conflict do nothing', p_table, p_table) using p_rows;
  get diagnostics n = row_count; return n;
end $$;
create or replace function public.record_import_audit(p_audit jsonb) returns void language sql security definer set search_path = source as
$$ insert into source.import_audit (source_file, sha256, rows_raw, duplicates_ignored, quarantined, rows_final) values (p_audit->>'source_file', p_audit->>'sha256', p_audit->'rows_raw', p_audit->'duplicates_ignored', p_audit->'quarantined', p_audit->'rows_final') $$;

revoke all on function public.import_source_rows(text, jsonb), public.record_import_audit(jsonb), public.seed_workspace(uuid) from public, anon, authenticated;
grant execute on function public.import_source_rows(text, jsonb), public.record_import_audit(jsonb) to service_role;
revoke execute on function public.get_source_snapshot(), public.get_source_audit(), public.bootstrap_workspace() from public, anon;
grant execute on function public.get_source_snapshot(), public.get_source_audit(), public.bootstrap_workspace() to authenticated;
do $$ declare f text; begin
  foreach f in array array['upsert_campaign_plan(uuid,uuid,jsonb,int)','set_plan_targets(uuid,jsonb,int)','add_demo_spend(uuid,text,text,date,int,text)','add_demo_checkin(uuid,text,text,text,timestamptz)','create_action_proposal(uuid,text,jsonb,int)','confirm_action_proposal(uuid,uuid,text)','reject_action_proposal(uuid,uuid)','reset_demo_workspace(uuid,text)'] loop
    execute format('revoke execute on function public.%s from public, anon; grant execute on function public.%s to authenticated', f, f); end loop; end $$;

create or replace function public.set_workspace_mode(p_ws uuid, p_mode text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_write(p_ws) then raise exception 'forbidden' using errcode = 'PT403'; end if;
  if p_mode not in ('historical','demo') then raise exception 'invalid mode' using errcode = 'PT422'; end if;
  update public.workspaces set mode = p_mode where id = p_ws;
end $$;
revoke execute on function public.set_workspace_mode(uuid, text) from public, anon; grant execute on function public.set_workspace_mode(uuid, text) to authenticated;
