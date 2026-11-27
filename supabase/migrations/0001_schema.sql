-- CampusFest Growth Center: schema + RLS. Idempotent-safe on a fresh Supabase project.
create extension if not exists pgcrypto;
create schema if not exists source;

-- ===== SOURCE (immutable historical data; NO grants to anon/authenticated; read only via get_source_snapshot()) =====
create table if not exists source.event (event_id int primary key default 1 check (event_id = 1), event_name text not null, history_start date not null, history_end date not null,
  event_starts_at timestamptz not null, event_ends_at timestamptz not null, timezone text not null, currency text not null, fictional boolean not null default true);
create table if not exists source.targets (effective_at timestamptz primary key, identified_external_people_goal int not null, registration_goal int not null, unique_external_visitors_goal int not null, marketing_budget_inr int not null, target_version text not null);
create table if not exists source.campaigns (campaign_id text primary key, campaign_name text not null, channel text not null, target_audience text, objective text, owner_id text not null, owner_name text not null, created_at timestamptz not null, planned_start_at timestamptz, planned_end_at timestamptz);
create table if not exists source.campaign_daily (activity_id text primary key, campaign_id text not null references source.campaigns, owner_id text, campaign_name text, owner_name text, activity_date date not null,
  impressions int not null, clicks int not null, reported_reach int not null, landing_page_sessions int not null, registration_starts int not null, marketing_spend_inr int not null, platform text);
create table if not exists source.people (person_id text primary key, person_name text not null, person_type text not null check (person_type in ('external','internal','staff','test')), first_seen_at timestamptz not null,
  first_touch_source text not null, first_campaign_id text references source.campaigns, first_campaign_name text, owner_id text, owner_name text);
create table if not exists source.lead_interactions (interaction_id text primary key, person_id text not null references source.people, person_name text, campaign_id text references source.campaigns, campaign_name text, owner_id text, owner_name text,
  occurred_at timestamptz not null, event_type text not null, detail text);
create table if not exists source.registrations (registration_id text primary key, person_id text not null references source.people, person_name text, campaign_id text references source.campaigns, campaign_name text, owner_id text, owner_name text, registered_at timestamptz not null);
create table if not exists source.registration_history (history_id text primary key, registration_id text not null references source.registrations, person_id text not null references source.people, person_name text,
  campaign_id text references source.campaigns, campaign_name text, owner_id text, owner_name text, effective_at timestamptz not null, status text not null check (status in ('interested','confirmed','cancelled','waitlisted')));
create table if not exists source.checkins (event_id text primary key, person_id text not null references source.people, person_name text, registration_id text references source.registrations, campaign_id text references source.campaigns, campaign_name text, owner_id text, owner_name text,
  occurred_at timestamptz not null, result text not null check (result in ('admitted','denied','pending')), verification text not null check (verification in ('verified','unverified')), source text not null check (source in ('scanner','manual')));
create table if not exists source.import_audit (id bigserial primary key, imported_at timestamptz not null default now(), source_file text, sha256 text not null, rows_raw jsonb, duplicates_ignored jsonb, quarantined jsonb, rows_final jsonb);
create index if not exists ix_daily_campaign_date on source.campaign_daily (campaign_id, activity_date);
create index if not exists ix_people_first_seen on source.people (first_seen_at);
create index if not exists ix_inter_person_type_time on source.lead_interactions (person_id, event_type, occurred_at);
create index if not exists ix_reg_person on source.registrations (person_id);
create index if not exists ix_hist_reg_eff on source.registration_history (registration_id, effective_at);
create index if not exists ix_chk_person_time on source.checkins (person_id, occurred_at);
revoke all on schema source from public, anon, authenticated;
revoke all on all tables in schema source from public, anon, authenticated;

-- ===== WORKSPACE (RLS) =====
create table if not exists public.workspaces (id uuid primary key default gen_random_uuid(), name text not null, owner_user_id uuid not null, mode text not null default 'demo' check (mode in ('historical','demo')),
  data_version int not null default 1, created_at timestamptz not null default now());
create table if not exists public.memberships (workspace_id uuid not null references public.workspaces on delete cascade, user_id uuid not null, role text not null check (role in ('owner','editor','viewer')), primary key (workspace_id, user_id));

create or replace function public.is_member(p_ws uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.memberships m where m.workspace_id = p_ws and m.user_id = auth.uid()) $$;
create or replace function public.can_write(p_ws uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.memberships m where m.workspace_id = p_ws and m.user_id = auth.uid() and m.role in ('owner','editor')) $$;

create table if not exists public.campaign_plans (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade, source_campaign_id text references source.campaigns,
  name text not null check (length(trim(name)) between 1 and 120), channel text, target_audience text, objective text, owner text, status text not null default 'planned' check (status in ('planned','active','paused','completed','cancelled')),
  planned_budget_inr int not null default 0 check (planned_budget_inr >= 0), start_date date, end_date date, version int not null default 1, deleted_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date), unique (id, workspace_id));
create unique index if not exists ux_plan_source on public.campaign_plans (workspace_id, source_campaign_id) where source_campaign_id is not null and deleted_at is null;

create table if not exists public.plan_targets (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade, effective_at timestamptz not null default now(),
  audience_goal int not null check (audience_goal >= 0), registration_goal int not null check (registration_goal >= 0), attendee_goal int not null check (attendee_goal >= 0), budget_inr int not null check (budget_inr >= 0),
  capacity int check (capacity is null or capacity > 0), version int not null default 1, created_at timestamptz not null default now());

create table if not exists public.experiments (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade, campaign_plan_id uuid, name text not null check (length(trim(name)) > 0),
  hypothesis text not null, primary_metric text not null, baseline numeric, threshold_value numeric not null, threshold_unit text not null, control_n int check (control_n is null or control_n >= 0), treatment_n int check (treatment_n is null or treatment_n >= 0),
  planned_budget int not null default 0 check (planned_budget >= 0), owner text, start_date date, end_date date, status text not null default 'planned' check (status in ('planned','running','completed','stopped')),
  decision text check (decision is null or decision in ('scale','change','stop','iterate')), guardrails jsonb not null default '[]', provenance text not null default 'proposed' check (provenance in ('proposed','user')),
  version int not null default 1, deleted_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date), unique (id, workspace_id), foreign key (campaign_plan_id, workspace_id) references public.campaign_plans (id, workspace_id));
create table if not exists public.experiment_observations (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade, experiment_id uuid not null, observed_at timestamptz not null default now(),
  arm text not null check (arm in ('control','treatment')), eligible_n int not null check (eligible_n >= 0), outcomes_n int not null check (outcomes_n >= 0), spend int not null default 0, metric text not null, provenance text not null default 'simulated' check (provenance in ('simulated','observed')),
  check (outcomes_n <= eligible_n), foreign key (experiment_id, workspace_id) references public.experiments (id, workspace_id) on delete cascade);

create table if not exists public.tasks (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade, campaign_plan_id uuid, experiment_id uuid,
  title text not null check (length(trim(title)) between 1 and 200), description text, owner text, priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  status text not null default 'todo' check (status in ('todo','in_progress','blocked','done')), due_date date, expected_outcome text, created_by uuid, created_via text not null default 'manual' check (created_via in ('manual','copilot')), proposal_id uuid,
  version int not null default 1, deleted_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (campaign_plan_id, workspace_id) references public.campaign_plans (id, workspace_id), foreign key (experiment_id, workspace_id) references public.experiments (id, workspace_id));

create table if not exists public.scenarios (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade, name text not null check (length(trim(name)) > 0), audience int not null check (audience >= 0),
  registration_rate numeric not null check (registration_rate between 0 and 100), showup_rate numeric not null check (showup_rate between 0 and 100), walkins int not null check (walkins >= 0), spend int not null check (spend >= 0), capacity int check (capacity is null or capacity > 0),
  assumptions text, created_at timestamptz not null default now());

-- Simulated demo overlay (append-only; never mutates source)
create table if not exists public.overlay_daily (workspace_id uuid not null references public.workspaces on delete cascade, activity_id text not null, campaign_id text not null references source.campaigns, activity_date date not null,
  marketing_spend_inr int not null check (marketing_spend_inr <> 0), note text, created_by uuid, created_at timestamptz not null default now(), primary key (workspace_id, activity_id));
create table if not exists public.overlay_people (workspace_id uuid not null references public.workspaces on delete cascade, person_id text not null, person_name text not null, person_type text not null default 'external' check (person_type = 'external'),
  first_seen_at timestamptz not null, first_touch_source text not null default 'walk_in', first_campaign_id text references source.campaigns, created_at timestamptz not null default now(), primary key (workspace_id, person_id));
create table if not exists public.overlay_checkins (workspace_id uuid not null references public.workspaces on delete cascade, event_id text not null, person_id text not null, registration_id text, campaign_id text references source.campaigns,
  occurred_at timestamptz not null, result text not null default 'admitted', verification text not null default 'verified', source text not null default 'manual', created_by uuid, created_at timestamptz not null default now(), primary key (workspace_id, event_id));

create table if not exists public.action_proposals (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade, user_id uuid not null, type text not null check (type in ('create_task')),
  validated_payload jsonb not null, status text not null default 'pending' check (status in ('pending','confirmed','rejected','expired')), expires_at timestamptz not null, payload_version int not null default 1, confirm_key text,
  executed_task_id uuid, created_at timestamptz not null default now(), decided_at timestamptz);
create table if not exists public.audit_log (id bigserial primary key, workspace_id uuid not null, actor uuid, entity text not null, entity_id text, action text not null, before jsonb, after jsonb, created_at timestamptz not null default now());
create table if not exists public.chat_threads (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade, user_id uuid not null, title text, created_at timestamptz not null default now());
create table if not exists public.chat_messages (id uuid primary key default gen_random_uuid(), thread_id uuid not null references public.chat_threads on delete cascade, workspace_id uuid not null references public.workspaces on delete cascade, user_id uuid not null,
  role text not null check (role in ('user','assistant')), content text not null, evidence jsonb, proposal_id uuid, created_at timestamptz not null default now());
create index if not exists ix_tasks_ws on public.tasks (workspace_id, status) where deleted_at is null;
create index if not exists ix_audit_ws on public.audit_log (workspace_id, created_at desc);
create index if not exists ix_msgs_thread on public.chat_messages (thread_id, created_at);

-- Row version + updated_at; audit trail (timestamps, actor, before/after)
create or replace function public.bump_version() returns trigger language plpgsql as $$ begin
  if new.workspace_id is distinct from old.workspace_id then raise exception 'workspace_id is immutable' using errcode = 'PT403'; end if;
  new.version := old.version + 1; new.updated_at := now(); return new; end $$;
create or replace function public.audit_row() returns trigger language plpgsql security definer set search_path = public as $$
declare v_ws uuid; v_id text; begin
  if tg_op = 'DELETE' then v_ws := (to_jsonb(old)->>'workspace_id')::uuid; v_id := coalesce(to_jsonb(old)->>'id', to_jsonb(old)->>'activity_id', to_jsonb(old)->>'event_id');
  else v_ws := (to_jsonb(new)->>'workspace_id')::uuid; v_id := coalesce(to_jsonb(new)->>'id', to_jsonb(new)->>'activity_id', to_jsonb(new)->>'event_id'); end if;
  insert into public.audit_log (workspace_id, actor, entity, entity_id, action, before, after)
  values (v_ws, auth.uid(), tg_table_name, v_id, lower(tg_op), case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null; end $$;
do $$ declare t text; begin
  foreach t in array array['campaign_plans','experiments','tasks'] loop
    execute format('drop trigger if exists trg_bump on public.%I; create trigger trg_bump before update on public.%I for each row execute function public.bump_version();', t, t); end loop;
  foreach t in array array['campaign_plans','plan_targets','experiments','experiment_observations','tasks','scenarios','overlay_daily','overlay_people','overlay_checkins','action_proposals'] loop
    execute format('drop trigger if exists trg_audit on public.%I; create trigger trg_audit after insert or update or delete on public.%I for each row execute function public.audit_row();', t, t); end loop;
end $$;

-- ===== RLS =====
do $$ declare t text; begin
  foreach t in array array['workspaces','memberships','campaign_plans','plan_targets','experiments','experiment_observations','tasks','scenarios','overlay_daily','overlay_people','overlay_checkins','action_proposals','audit_log','chat_threads','chat_messages'] loop
    execute format('alter table public.%I enable row level security', t); end loop; end $$;
drop policy if exists p_ws_sel on public.workspaces; create policy p_ws_sel on public.workspaces for select to authenticated using (public.is_member(id));
drop policy if exists p_mem_sel on public.memberships; create policy p_mem_sel on public.memberships for select to authenticated using (user_id = auth.uid());
do $$ declare t text; begin
  foreach t in array array['campaign_plans','plan_targets','experiments','experiment_observations','tasks','scenarios','overlay_daily','overlay_people','overlay_checkins','action_proposals','audit_log','chat_threads','chat_messages'] loop
    execute format('drop policy if exists p_sel on public.%I; create policy p_sel on public.%I for select to authenticated using (public.is_member(workspace_id))', t, t); end loop;
  -- direct writes only where RPC-level atomicity is not required; plans/targets/overlay/proposals are RPC-only (no write policies)
  foreach t in array array['experiments','experiment_observations','tasks','scenarios'] loop
    execute format('drop policy if exists p_ins on public.%I; create policy p_ins on public.%I for insert to authenticated with check (public.can_write(workspace_id))', t, t);
    execute format('drop policy if exists p_upd on public.%I; create policy p_upd on public.%I for update to authenticated using (public.can_write(workspace_id)) with check (public.can_write(workspace_id))', t, t); end loop;
  foreach t in array array['chat_threads','chat_messages'] loop
    execute format('drop policy if exists p_ins on public.%I; create policy p_ins on public.%I for insert to authenticated with check (public.is_member(workspace_id) and user_id = auth.uid())', t, t); end loop;
end $$;
drop policy if exists p_sel on public.chat_threads; create policy p_sel on public.chat_threads for select to authenticated using (user_id = auth.uid() and public.is_member(workspace_id));
drop policy if exists p_sel on public.chat_messages; create policy p_sel on public.chat_messages for select to authenticated using (user_id = auth.uid() and public.is_member(workspace_id));
-- Least privilege independent of platform default grants: RLS is a second layer, not the only one.
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to authenticated, service_role;
grant select on all tables in schema public to authenticated;
grant insert, update on public.experiments, public.experiment_observations, public.tasks, public.scenarios to authenticated;
grant insert on public.chat_threads, public.chat_messages to authenticated;
