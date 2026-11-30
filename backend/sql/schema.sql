-- Project Manager — self-hosted PostgreSQL schema (VPS).
-- Mirrors the tables the frontend uses, with the same row-level security rules.
-- The server connects as pm_server (owner); user requests run as pm_api with
-- the caller id in the pm.uid setting, so RLS policies decide access.

create extension if not exists pgcrypto;

do $$ begin
  create type pm_role as enum ('super_admin', 'admin', 'manager', 'user');
exception when duplicate_object then null; end $$;
do $$ begin
  create type pm_status as enum ('active', 'disabled', 'pending', 'invited');
exception when duplicate_object then null; end $$;

-- pm_api is created once by the postgres superuser (see deploy/setup notes).
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'pm_api') then
    raise exception 'role pm_api missing: create it as postgres first';
  end if;
end $$;

-- ── Accounts (server-only; never exposed through the REST layer) ──────────
create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text,
  email_confirmed_at timestamptz,
  user_meta jsonb not null default '{}'::jsonb,
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists refresh_tokens (
  token_hash text primary key,
  account_id uuid not null references accounts(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_refresh_tokens_account_id on refresh_tokens(account_id);

-- One-time links: email confirmation, invite, password recovery.
create table if not exists auth_links (
  token_hash text primary key,
  account_id uuid not null references accounts(id) on delete cascade,
  kind text not null check (kind in ('signup', 'invite', 'recovery')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- ── App tables (same shape as before) ─────────────────────────────────────
create table if not exists workspaces (
  id uuid primary key default gen_random_uuid(),
  company_key text,
  name text not null,
  owner_id uuid,
  status pm_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approval_status text not null default 'pending',
  email_verified boolean not null default false,
  approved_by uuid,
  approved_at timestamptz,
  rejected_reason text,
  requested_at timestamptz not null default now(),
  plan text not null default 'standard',
  max_users integer not null default 10,
  deleted_at timestamptz
);

create table if not exists profiles (
  id uuid primary key,
  workspace_id uuid references workspaces(id) on delete cascade,
  legacy_user_id text,
  role pm_role not null default 'user',
  username text not null,
  full_name text not null,
  email text not null,
  manager_id uuid,
  profile_json jsonb not null default '{}'::jsonb,
  status pm_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_profiles_workspace_id on profiles(workspace_id);
create index if not exists idx_profiles_username_lower on profiles(lower(username));

create table if not exists app_state (
  workspace_id uuid primary key references workspaces(id) on delete cascade,
  state_json jsonb not null,
  saved_by uuid,
  updated_at timestamptz not null default now(),
  state_version bigint not null default 0
);

create table if not exists app_state_history (
  id bigserial primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  state_json jsonb not null,
  saved_by uuid,
  task_count integer,
  project_count integer,
  user_count integer,
  archived_at timestamptz not null default now()
);
create index if not exists idx_app_state_history_workspace_id on app_state_history(workspace_id, id desc);

create table if not exists app_settings (
  workspace_id uuid primary key references workspaces(id) on delete cascade,
  settings_json jsonb not null default '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references workspaces(id) on delete cascade,
  type text not null,
  recipient text,
  subject text,
  body text,
  status text not null,
  payload_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_notifications_workspace_id on notifications(workspace_id, created_at desc);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references workspaces(id) on delete cascade,
  actor_id uuid,
  actor_label text,
  action text not null,
  entity_type text,
  entity_id uuid,
  details_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  legacy_id text
);
create unique index if not exists idx_audit_logs_workspace_id_legacy_id on audit_logs(workspace_id, legacy_id);

create table if not exists project_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id text,
  sender_id uuid,
  sender_name text,
  body text not null,
  created_at timestamptz not null default now(),
  recipient_id uuid
);
create index if not exists idx_project_messages_workspace_id on project_messages(workspace_id, created_at);

-- File metadata for uploaded attachments (bytes live on disk).
create table if not exists stored_files (
  path text primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  content_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0,
  created_by uuid,
  created_at timestamptz not null default now()
);

-- ── Caller helpers (pm.uid is set per request by the server) ──────────────
create or replace function pm_uid() returns uuid language sql stable as $$
  select nullif(current_setting('pm.uid', true), '')::uuid
$$;
create or replace function pm_workspace_id() returns uuid language sql stable security definer set search_path = public as $$
  select workspace_id from profiles where id = pm_uid()
$$;
create or replace function pm_role() returns pm_role language sql stable security definer set search_path = public as $$
  select role from profiles where id = pm_uid()
$$;
create or replace function pm_same_workspace(target uuid) returns boolean language sql stable security definer set search_path = public as $$
  select target is not null and target = pm_workspace_id()
$$;
create or replace function pm_is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = pm_uid() and role in ('admin', 'super_admin') and status = 'active')
$$;
create or replace function pm_is_super_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = pm_uid() and role = 'super_admin' and status = 'active')
$$;
create or replace function pm_is_active_member() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = pm_uid() and status = 'active' and workspace_id is not null)
$$;
create or replace function pm_workspace_approved() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspaces w where w.id = pm_workspace_id() and w.approval_status = 'active' and w.deleted_at is null)
$$;

-- ── app_state: version bump, empty-write guard, history archive ───────────
create or replace function pm_bump_app_state_version() returns trigger language plpgsql as $$
begin
  new.state_version := coalesce(old.state_version, 0) + 1;
  new.updated_at := now();
  return new;
end $$;

create or replace function pm_guard_app_state() returns trigger language plpgsql as $$
declare
  old_tasks int := coalesce(jsonb_array_length(old.state_json->'tasks'), 0);
  new_tasks int := coalesce(jsonb_array_length(new.state_json->'tasks'), 0);
  old_projects int := coalesce(jsonb_array_length(old.state_json->'projects'), 0);
  new_projects int := coalesce(jsonb_array_length(new.state_json->'projects'), 0);
begin
  if old_tasks > 0 and new_tasks = 0 and old_projects > 0 and new_projects = 0 then
    raise exception 'pm_guard: bosh state yazisi bloklandi (evvel % task / % layihe var idi)', old_tasks, old_projects
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create or replace function pm_thin_app_state_history(ws uuid) returns void language sql security definer set search_path = public as $$
  with sechim as (
    select id,
      case
        when archived_at > now() - interval '24 hours' then to_char(archived_at, 'YYYYMMDDHH24') || (extract(minute from archived_at)::int / 30)::text
        when archived_at > now() - interval '7 days' then to_char(archived_at, 'YYYYMMDD') || 'h' || (extract(hour from archived_at)::int / 3)::text
        else to_char(archived_at, 'YYYYMMDD')
      end as qutu
    from app_state_history where workspace_id = ws and archived_at > now() - interval '90 days'
  ),
  qutu_liderleri as (
    select id from (select id, row_number() over (partition by qutu order by id desc) as sira from sechim) t where sira = 1
  ),
  en_yeniler as (
    select id from app_state_history where workspace_id = ws order by archived_at desc, id desc limit 20
  ),
  saxlanilanlar as (select id from qutu_liderleri union select id from en_yeniler)
  delete from app_state_history h where h.workspace_id = ws and not exists (select 1 from saxlanilanlar s where s.id = h.id);
$$;

create or replace function pm_archive_app_state() returns trigger language plpgsql security definer set search_path = public as $$
declare son jsonb;
begin
  select state_json into son from app_state_history where workspace_id = new.workspace_id order by id desc limit 1;
  if son is not null and son = new.state_json then return new; end if;
  insert into app_state_history (workspace_id, state_json, saved_by, task_count, project_count, user_count)
  values (
    new.workspace_id, new.state_json, new.saved_by,
    jsonb_array_length(coalesce(new.state_json->'tasks', '[]'::jsonb)),
    jsonb_array_length(coalesce(new.state_json->'projects', '[]'::jsonb)),
    jsonb_array_length(coalesce(new.state_json->'users', '[]'::jsonb))
  );
  perform pm_thin_app_state_history(new.workspace_id);
  return new;
end $$;

create or replace function pm_guard_approval_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.approval_status is distinct from old.approval_status and not pm_is_super_admin()
     and current_setting('pm.service', true) is distinct from 'on' then
    raise exception 'Yalnız super-admin approval_status dəyişə bilər';
  end if;
  return new;
end $$;

-- Realtime: notify the server; payload carries only ids (rows are re-read).
create or replace function pm_notify_change() returns trigger language plpgsql as $$
begin
  perform pg_notify('pm_changes', json_build_object('table', tg_table_name, 'op', tg_op, 'workspace_id', new.workspace_id,
    'id', to_jsonb(new)->>'id')::text);
  return new;
end $$;

drop trigger if exists app_state_version_bump on app_state;
create trigger app_state_version_bump before update on app_state for each row execute function pm_bump_app_state_version();
drop trigger if exists pm_guard_app_state_trg on app_state;
create trigger pm_guard_app_state_trg before update on app_state for each row execute function pm_guard_app_state();
drop trigger if exists app_state_archive on app_state;
create trigger app_state_archive after insert or update on app_state for each row execute function pm_archive_app_state();
drop trigger if exists app_state_notify on app_state;
create trigger app_state_notify after update on app_state for each row execute function pm_notify_change();
drop trigger if exists project_messages_notify on project_messages;
create trigger project_messages_notify after insert on project_messages for each row execute function pm_notify_change();
drop trigger if exists trg_guard_approval_change on workspaces;
create trigger trg_guard_approval_change before update on workspaces for each row execute function pm_guard_approval_change();

-- ── Row-level security (same rules as before) ─────────────────────────────
alter table workspaces enable row level security;
alter table profiles enable row level security;
alter table app_state enable row level security;
alter table app_state_history enable row level security;
alter table app_settings enable row level security;
alter table notifications enable row level security;
alter table audit_logs enable row level security;
alter table project_messages enable row level security;

drop policy if exists ws_read on workspaces;
create policy ws_read on workspaces for select using (id = pm_workspace_id() or owner_id = pm_uid() or pm_is_super_admin());
drop policy if exists ws_insert on workspaces;
create policy ws_insert on workspaces for insert with check (owner_id = pm_uid() and approval_status = 'pending');
drop policy if exists ws_update on workspaces;
create policy ws_update on workspaces for update
  using ((id = pm_workspace_id() and pm_is_admin()) or pm_is_super_admin())
  with check ((id = pm_workspace_id() and pm_is_admin()) or pm_is_super_admin());

drop policy if exists prof_read on profiles;
create policy prof_read on profiles for select using (id = pm_uid() or pm_same_workspace(workspace_id) or pm_is_super_admin());
drop policy if exists prof_insert on profiles;
create policy prof_insert on profiles for insert with check (
  id = pm_uid() and role = 'admin'
  and exists (select 1 from workspaces w where w.id = profiles.workspace_id and w.owner_id = pm_uid()));
drop policy if exists prof_update_own on profiles;
create policy prof_update_own on profiles for update using (id = pm_uid())
  with check (id = pm_uid() and workspace_id = pm_workspace_id() and role = pm_role());
drop policy if exists prof_update_admin on profiles;
create policy prof_update_admin on profiles for update
  using ((pm_same_workspace(workspace_id) and pm_is_admin()) or pm_is_super_admin())
  with check ((pm_same_workspace(workspace_id) and pm_is_admin()) or pm_is_super_admin());

drop policy if exists state_read on app_state;
create policy state_read on app_state for select using ((pm_same_workspace(workspace_id) and pm_workspace_approved()) or pm_is_super_admin());
drop policy if exists state_insert on app_state;
create policy state_insert on app_state for insert with check (
  (pm_same_workspace(workspace_id) and pm_is_active_member() and pm_workspace_approved()) or pm_is_super_admin());
drop policy if exists state_update on app_state;
create policy state_update on app_state for update
  using ((pm_same_workspace(workspace_id) and pm_is_active_member() and pm_workspace_approved()) or pm_is_super_admin())
  with check ((pm_same_workspace(workspace_id) and pm_is_active_member() and pm_workspace_approved()) or pm_is_super_admin());

drop policy if exists history_read on app_state_history;
create policy history_read on app_state_history for select using ((pm_same_workspace(workspace_id) and pm_is_admin()) or pm_is_super_admin());

drop policy if exists settings_read on app_settings;
create policy settings_read on app_settings for select using ((pm_same_workspace(workspace_id) and pm_workspace_approved()) or pm_is_super_admin());
drop policy if exists settings_write on app_settings;
create policy settings_write on app_settings for all
  using ((pm_same_workspace(workspace_id) and pm_is_admin() and pm_workspace_approved()) or pm_is_super_admin())
  with check ((pm_same_workspace(workspace_id) and pm_is_admin() and pm_workspace_approved()) or pm_is_super_admin());

drop policy if exists notif_read on notifications;
create policy notif_read on notifications for select using (pm_same_workspace(workspace_id) or pm_is_super_admin());
drop policy if exists notif_insert on notifications;
create policy notif_insert on notifications for insert with check (
  workspace_id is null or (pm_same_workspace(workspace_id) and pm_is_admin()) or pm_is_super_admin());

drop policy if exists audit_read on audit_logs;
create policy audit_read on audit_logs for select using (pm_same_workspace(workspace_id) or pm_is_super_admin());
drop policy if exists audit_insert on audit_logs;
create policy audit_insert on audit_logs for insert with check (pm_same_workspace(workspace_id) or pm_is_super_admin());

drop policy if exists msg_read on project_messages;
create policy msg_read on project_messages for select using (
  (pm_same_workspace(workspace_id) and (recipient_id is null or sender_id = pm_uid() or recipient_id = pm_uid())) or pm_is_super_admin());
drop policy if exists msg_insert on project_messages;
create policy msg_insert on project_messages for insert with check (pm_same_workspace(workspace_id) and sender_id = pm_uid());
drop policy if exists msg_delete on project_messages;
create policy msg_delete on project_messages for delete using (
  sender_id = pm_uid() or (pm_same_workspace(workspace_id) and pm_is_admin()) or pm_is_super_admin());

-- ── Grants for the request role ───────────────────────────────────────────
grant usage on schema public to pm_api;
grant select, insert, update on workspaces, profiles, app_state, app_settings to pm_api;
grant delete on app_settings to pm_api;
grant select on app_state_history to pm_api;
grant select, insert on notifications, audit_logs to pm_api;
grant select, insert, delete on project_messages to pm_api;
grant usage, select on all sequences in schema public to pm_api;
grant execute on all functions in schema public to pm_api;
