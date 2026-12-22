-- مخطط قاعدة بيانات منصة الوكيل الذكي (PostgreSQL 16+)
-- القواعد: كل id هو UUIDv7 يولّده العميل/السيرفر. كل عمود *_enc مشفر AES-256-GCM بمفتاح الشركة قبل الحفظ.
-- الأدوار: app_user (طلبات الشركات، خاضع لـ RLS) | app_auth (الدخول فقط) | app_platform (لوحة المالك العام، لا يرى مهام العملاء)
-- التطبيق لا يتصل أبداً بحساب مالك الجداول، لأنه يتجاوز RLS.
begin;

do $$ declare r text; begin
  foreach r in array array['app_user','app_auth','app_platform'] loop
    if not exists (select from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
end $$;

create function app_tenant() returns uuid language sql stable
as $$ select nullif(current_setting('app.tenant_id', true), '')::uuid $$;

create function touch_row() returns trigger language plpgsql as $$
begin new.updated_at := now(); new.version := old.version + 1; return new; end $$;

create function forbid_change() returns trigger language plpgsql as $$
begin raise exception 'audit_log is append-only'; end $$;

---------- 1) المنصة والباقات ----------
create table platform_settings (               -- أيام التجربة، فترة السماح... تُعدَّل من لوحة المالك
  key text primary key, value jsonb not null, updated_at timestamptz not null default now());

create table subscription_plans (
  id uuid primary key, code text not null unique, name_ar text not null, name_en text not null,
  currency char(3) not null,
  price_semiannual numeric(12,2) not null check (price_semiannual >= 0),
  price_annual numeric(12,2) not null check (price_annual >= 0),
  max_users int not null check (max_users > 0),
  max_agents int not null check (max_agents > 0),
  max_runs_per_month int not null check (max_runs_per_month > 0),
  features jsonb not null default '{}',        -- custom_domain, master_node, whatsapp
  is_public boolean not null default false,
  version int not null default 1, updated_at timestamptz not null default now());

create table tenants (
  id uuid primary key, name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'),
  logo_file_id uuid, theme jsonb not null default '{}', locale text not null default 'ar',
  timezone text not null default 'Africa/Cairo',
  status text not null default 'trial' check (status in ('trial','active','read_only','suspended')),
  created_at timestamptz not null default now(),
  version int not null default 1, updated_at timestamptz not null default now());

create table tenant_domains (
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  domain text not null unique, verified_at timestamptz);
create index on tenant_domains (tenant_id);

create table tenant_keys (                     -- مفتاح الشركة نفسه مغلف بمفتاح رئيسي خارج القاعدة
  tenant_id uuid not null references tenants on delete cascade, key_version int not null,
  wrapped_key bytea not null, created_at timestamptz not null default now(),
  primary key (tenant_id, key_version));

---------- 2) المستخدمون والصلاحيات ----------
create table users (
  id uuid primary key, email text not null, name text not null,
  password_hash text not null,                 -- Argon2id
  totp_secret_enc bytea, totp_enabled_at timestamptz, email_verified_at timestamptz,
  failed_logins int not null default 0, locked_until timestamptz,
  is_platform_admin boolean not null default false,
  deletion_requested_at timestamptz,           -- حذف الحساب (شرط Google Play)
  created_at timestamptz not null default now());
create unique index users_email_uq on users (lower(email));

create table roles (
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  name text not null, is_owner boolean not null default false,
  unique (tenant_id, id), unique (tenant_id, name));

create table role_permissions (
  tenant_id uuid not null, role_id uuid not null, resource text not null,
  action text not null check (action in ('view','create','update','delete','export')),
  primary key (tenant_id, role_id, resource, action),
  foreign key (tenant_id, role_id) references roles (tenant_id, id) on delete cascade);

create table memberships (
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  user_id uuid not null references users on delete cascade, role_id uuid,
  status text not null default 'PENDING_APPROVAL'
    check (status in ('PENDING_APPROVAL','CHANGES_REQUESTED','ACTIVE','REJECTED','SUSPENDED')),
  profile_enc bytea, review_note text, reviewed_by uuid references users on delete set null, reviewed_at timestamptz,
  version int not null default 1, updated_at timestamptz not null default now(),
  unique (tenant_id, id), unique (tenant_id, user_id),
  foreign key (tenant_id, role_id) references roles (tenant_id, id),
  check (status <> 'ACTIVE' or role_id is not null));
create index on memberships (user_id);

create table invitations (
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  token_hash bytea not null unique, role_id uuid, expires_at timestamptz not null,
  max_uses int not null default 1, uses int not null default 0, revoked_at timestamptz,
  check (uses <= max_uses),
  foreign key (tenant_id, role_id) references roles (tenant_id, id));
create index on invitations (tenant_id);

create table sessions (                        -- Refresh rotation: إعادة استخدام توكن مستبدل تُبطل family كاملة
  id uuid primary key, tenant_id uuid references tenants on delete cascade,
  user_id uuid not null references users on delete cascade, family_id uuid not null,
  refresh_hash bytea not null unique, replaced_by uuid, ip inet, user_agent text,
  expires_at timestamptz not null, revoked_at timestamptz, created_at timestamptz not null default now());
create index on sessions (tenant_id, user_id);
create index on sessions (family_id);

---------- 3) الاشتراكات والفواتير ----------
create table subscriptions (                   -- السعر والحدود منسوخة وقت الاشتراك (Grandfathered)
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  plan_id uuid not null references subscription_plans,
  period text not null check (period in ('trial','semiannual','annual')),
  price numeric(12,2) not null check (price >= 0), currency char(3) not null, limits jsonb not null,
  starts_at timestamptz not null, ends_at timestamptz not null, grace_ends_at timestamptz not null,
  status text not null check (status in ('active','grace','expired','cancelled')),
  unique (tenant_id, id), check (ends_at > starts_at and grace_ends_at >= ends_at));
create unique index one_live_subscription on subscriptions (tenant_id) where status in ('active','grace');

create table invoices (
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  subscription_id uuid not null, number bigint generated always as identity unique,
  amount numeric(12,2) not null check (amount >= 0), currency char(3) not null,
  status text not null default 'open' check (status in ('open','paid','void')),
  issued_at timestamptz not null default now(), unique (tenant_id, id),
  foreign key (tenant_id, subscription_id) references subscriptions (tenant_id, id));

create table payments (
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  invoice_id uuid not null, amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('bank_transfer','instapay','vodafone_cash','gateway')),
  idempotency_key uuid not null unique, external_ref text,
  confirmed_by uuid references users on delete set null, created_at timestamptz not null default now(),
  foreign key (tenant_id, invoice_id) references invoices (tenant_id, id));
create index on payments (tenant_id);

create table renewal_notices (                 -- يضمن إرسال كل تنبيه (30/15/3) مرة واحدة
  tenant_id uuid not null, subscription_id uuid not null, days_before int not null,
  sent_at timestamptz not null default now(), primary key (tenant_id, subscription_id, days_before),
  foreign key (tenant_id, subscription_id) references subscriptions (tenant_id, id) on delete cascade);

---------- 4) الوكيل: النماذج، الأدوات، المهام ----------
create table model_providers (                 -- FreeLLMAPI أو أي API متوافق مع OpenAI
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  name text not null, base_url text not null check (base_url ~ '^https?://'),
  api_key_enc bytea not null, default_model text not null, is_enabled boolean not null default true,
  version int not null default 1, updated_at timestamptz not null default now(),
  unique (tenant_id, id), unique (tenant_id, name));

create table agents (
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  created_by uuid references users on delete set null, name text not null, instructions_enc bytea not null,
  provider_id uuid not null, fallback_provider_id uuid, model text,
  max_steps int not null default 20 check (max_steps between 1 and 100),
  is_enabled boolean not null default true,
  version int not null default 1, updated_at timestamptz not null default now(), unique (tenant_id, id),
  foreign key (tenant_id, provider_id) references model_providers (tenant_id, id),
  foreign key (tenant_id, fallback_provider_id) references model_providers (tenant_id, id));

create table tool_installs (                   -- أدوات مدمجة، أو MCP من السجل الرسمي/رابط، أو Skill نصية
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  source text not null check (source in ('builtin','mcp_registry','mcp_url','skill')),
  ref text not null, pinned_version text not null, manifest_hash bytea not null, manifest jsonb not null,
  endpoint text check (endpoint ~ '^https://'), credentials_enc bytea,
  installed_by uuid references users on delete set null, is_enabled boolean not null default true,
  version int not null default 1, updated_at timestamptz not null default now(),
  unique (tenant_id, id), unique (tenant_id, source, ref),
  check (source not in ('mcp_registry','mcp_url') or endpoint is not null));

create table agent_tools (                     -- ask = الوكيل يستأذنك قبل كل استخدام
  tenant_id uuid not null, agent_id uuid not null, tool_id uuid not null,
  mode text not null default 'ask' check (mode in ('auto','ask','deny')),
  primary key (tenant_id, agent_id, tool_id),
  foreign key (tenant_id, agent_id) references agents (tenant_id, id) on delete cascade,
  foreign key (tenant_id, tool_id) references tool_installs (tenant_id, id) on delete cascade);

create table channels (                        -- وجهات النتائج
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  user_id uuid not null references users on delete cascade,
  kind text not null check (kind in ('app','telegram','whatsapp')),
  address_enc bytea, credentials_enc bytea, webhook_hash bytea unique, verified_at timestamptz,
  version int not null default 1, updated_at timestamptz not null default now(), unique (tenant_id, id));

create table tasks (
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  created_by uuid references users on delete set null, agent_id uuid not null,
  title_enc bytea not null, prompt_enc bytea not null, priority smallint not null default 2 check (priority between 1 and 4),
  status text not null default 'queued'
    check (status in ('draft','queued','running','waiting_approval','done','failed','cancelled','scheduled')),
  due_at timestamptz, cron text, timezone text not null default 'Africa/Cairo', next_run_at timestamptz,
  lease_until timestamptz,                     -- لو توقف العامل فجأة تُسترد المهمة بعد انتهاء المهلة
  created_by_run uuid,                         -- مهمة أنشأها الوكيل بنفسه: لا يُسمح لها بإنشاء مهام أخرى
  deleted_at timestamptz, created_at timestamptz not null default now(),
  version int not null default 1, updated_at timestamptz not null default now(), unique (tenant_id, id),
  foreign key (tenant_id, agent_id) references agents (tenant_id, id));
create index on tasks (tenant_id, status, priority);
create index tasks_due on tasks (next_run_at) where status in ('queued','scheduled','running') and deleted_at is null;

create table task_channels (
  tenant_id uuid not null, task_id uuid not null, channel_id uuid not null,
  primary key (tenant_id, task_id, channel_id),
  foreign key (tenant_id, task_id) references tasks (tenant_id, id) on delete cascade,
  foreign key (tenant_id, channel_id) references channels (tenant_id, id) on delete cascade);

create table task_runs (
  id uuid primary key, tenant_id uuid not null, task_id uuid not null,
  scheduled_for timestamptz not null,
  status text not null default 'running' check (status in ('running','waiting_approval','done','failed','cancelled')),
  result_enc bytea, error text, tokens_in bigint not null default 0, tokens_out bigint not null default 0,
  attempts int not null default 1, started_at timestamptz not null default now(), finished_at timestamptz,
  unique (tenant_id, id), unique (tenant_id, task_id, scheduled_for),   -- لا يتكرر تشغيل نفس الموعد
  foreign key (tenant_id, task_id) references tasks (tenant_id, id) on delete cascade);

create table run_steps (                       -- كل خطوة تفكير/أداة + موافقتك عليها
  id uuid primary key, tenant_id uuid not null, run_id uuid not null, seq int not null,
  kind text not null check (kind in ('model','tool')), tool_id uuid, model_used text,
  input_enc bytea, output_enc bytea,
  status text not null check (status in ('waiting_approval','approved','rejected','running','done','failed')),
  decided_by uuid references users on delete set null, decided_at timestamptz,
  created_at timestamptz not null default now(), unique (tenant_id, run_id, seq),
  foreign key (tenant_id, run_id) references task_runs (tenant_id, id) on delete cascade,
  foreign key (tenant_id, tool_id) references tool_installs (tenant_id, id) on delete set null (tool_id));

create table deliveries (                      -- النتيجة تصل لكل قناة مرة واحدة
  id uuid primary key, tenant_id uuid not null, run_id uuid not null, channel_id uuid not null,
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  attempts int not null default 0, next_attempt_at timestamptz not null default now(), last_error text, sent_at timestamptz,
  unique (tenant_id, run_id, channel_id),
  foreign key (tenant_id, run_id) references task_runs (tenant_id, id) on delete cascade,
  foreign key (tenant_id, channel_id) references channels (tenant_id, id) on delete cascade);
create index deliveries_due on deliveries (next_attempt_at) where status = 'pending';

create table messages (                        -- المحادثة مع الوكيل
  id uuid primary key, tenant_id uuid not null, agent_id uuid not null,
  user_id uuid not null references users on delete cascade, task_id uuid,
  role text not null check (role in ('user','assistant')), body_enc bytea not null,
  created_at timestamptz not null default now(), unique (tenant_id, id),
  foreign key (tenant_id, agent_id) references agents (tenant_id, id) on delete cascade,
  foreign key (tenant_id, task_id) references tasks (tenant_id, id) on delete set null (task_id));
create index on messages (tenant_id, agent_id, user_id, created_at);

create table agent_memories (
  id uuid primary key, tenant_id uuid not null, agent_id uuid not null,
  user_id uuid not null references users on delete cascade, body_enc bytea not null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, agent_id) references agents (tenant_id, id) on delete cascade);
create index on agent_memories (tenant_id, agent_id, user_id);

create table content_reports (                 -- الإبلاغ عن محتوى AI من داخل التطبيق (شرط Google Play)
  id uuid primary key, tenant_id uuid not null, message_id uuid, run_id uuid,
  reported_by uuid references users on delete set null, reason text not null,
  created_at timestamptz not null default now(), check (num_nonnulls(message_id, run_id) >= 1),
  foreign key (tenant_id, message_id) references messages (tenant_id, id) on delete cascade,
  foreign key (tenant_id, run_id) references task_runs (tenant_id, id) on delete cascade);
create index on content_reports (tenant_id);

create table files (
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  uploaded_by uuid references users on delete set null, run_id uuid, storage_key uuid not null unique,
  original_name text not null, mime text not null, size_bytes bigint not null check (size_bytes > 0),
  sha256 bytea not null, created_at timestamptz not null default now(), unique (tenant_id, id),
  foreign key (tenant_id, run_id) references task_runs (tenant_id, id) on delete set null (run_id));
alter table tenants add foreign key (id, logo_file_id) references files (tenant_id, id) on delete set null (logo_file_id);

---------- 5) الأجهزة والمزامنة والتدقيق ----------
create table devices (
  id uuid primary key, tenant_id uuid not null references tenants on delete cascade,
  user_id uuid not null references users on delete cascade,
  kind text not null check (kind in ('mobile','web','master')), fingerprint_hash bytea not null,
  hmac_key_enc bytea, push_token_enc bytea, approved_by uuid references users on delete set null,
  approved_at timestamptz, revoked_at timestamptz, last_seen_at timestamptz,
  unique (tenant_id, id), unique (tenant_id, user_id, fingerprint_hash));
create unique index one_master_node on devices (tenant_id)
  where kind = 'master' and approved_at is not null and revoked_at is null;

create table sync_operations (
  tenant_id uuid not null, idempotency_key uuid not null, device_id uuid not null,
  user_id uuid not null references users on delete cascade,
  entity text not null, entity_id uuid not null, op text not null check (op in ('create','update','delete')),
  base_version int, outcome text not null check (outcome in ('applied','conflict','rejected')),
  received_at timestamptz not null default now(), primary key (tenant_id, idempotency_key),
  foreign key (tenant_id, device_id) references devices (tenant_id, id) on delete cascade);

create table audit_log (                       -- بلا مفاتيح خارجية عمداً: يبقى السجل بعد حذف الحساب
  id uuid primary key, tenant_id uuid, user_id uuid, action text not null, entity text, entity_id uuid,
  ip inet, meta jsonb not null default '{}', created_at timestamptz not null default now());
create index on audit_log (tenant_id, created_at);
create trigger audit_immutable before update or delete or truncate on audit_log
  for each statement execute function forbid_change();

---------- 6) العزل والصلاحيات ----------
do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c
           where c.table_schema = 'public' and c.column_name = 'version' loop
    execute format('create trigger touch before update on %I for each row execute function touch_row()', t);
  end loop;
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
  for t in select c.table_name from information_schema.columns c
           where c.table_schema = 'public' and c.column_name = 'tenant_id' loop
    execute format('create policy tenant_isolation on %I to app_user using (tenant_id = (select app_tenant()))
                    with check (tenant_id = (select app_tenant()))', t);
    execute format('grant select, insert, update, delete on %I to app_user', t);
  end loop;
  -- المالك العام: الفوترة والشركات فقط
  foreach t in array array['platform_settings','subscription_plans','tenants','tenant_domains',
                           'subscriptions','invoices','payments','renewal_notices'] loop
    execute format('create policy platform_all on %I to app_platform using (true) with check (true)', t);
    execute format('grant select, insert, update, delete on %I to app_platform', t);
  end loop;
  -- الدخول والتسجيل
  foreach t in array array['users','sessions','memberships','invitations','roles','role_permissions','tenants','tenant_keys'] loop
    execute format('create policy auth_all on %I to app_auth using (true) with check (true)', t);
    execute format('grant select, insert, update on %I to app_auth', t);
  end loop;
end $$;

-- الشركة لا تعدّل اشتراكها أو فواتيرها أو مفاتيحها أو جلساتها بنفسها
revoke insert, update, delete on subscriptions, invoices, payments, renewal_notices, tenant_keys, sessions from app_user;
revoke update, delete on audit_log, sync_operations from app_user;
grant insert on audit_log to app_auth, app_platform;
create policy audit_write_auth on audit_log for insert to app_auth, app_platform with check (true);

create policy own_tenant on tenants to app_user using (id = (select app_tenant())) with check (id = (select app_tenant()));
grant select, update (name, logo_file_id, theme, locale, timezone) on tenants to app_user;

create policy coworkers on users for select to app_user
  using (exists (select from memberships m where m.user_id = users.id and m.tenant_id = (select app_tenant())));
grant select (id, email, name) on users to app_user;

create policy public_plans on subscription_plans for select to app_user, app_auth using (is_public);
grant select on subscription_plans to app_user, app_auth;

-- عبور محدود بين الشركات: يرجع المعرفات فقط، ثم يكمل العامل داخل سياق الشركة
create function claim_due_tasks(batch int) returns table (tenant_id uuid, task_id uuid, scheduled_for timestamptz)
language sql security definer set search_path = pg_catalog, public as $$
  with due as (
    select t.id, t.next_run_at from tasks t join tenants n on n.id = t.tenant_id
    where t.next_run_at <= now() and t.deleted_at is null
      and (t.status in ('queued','scheduled') or (t.status = 'running' and t.lease_until < now()))
      and n.status in ('trial','active')
    order by t.priority, t.next_run_at limit least(batch, 100) for update of t skip locked)
  update tasks t set status = 'running', lease_until = now() + interval '10 minutes' from due where t.id = due.id
  returning t.tenant_id, t.id, due.next_run_at $$;

create function resolve_webhook(h bytea) returns table (tenant_id uuid, channel_id uuid)
language sql stable security definer set search_path = pg_catalog, public as $$
  select c.tenant_id, c.id from channels c where c.webhook_hash = h and c.verified_at is not null $$;

create function claim_deliveries(batch int) returns table (tenant_id uuid, delivery_id uuid)
language sql security definer set search_path = pg_catalog, public as $$
  with due as (
    select d.id from deliveries d where d.status = 'pending' and d.next_attempt_at <= now()
    order by d.next_attempt_at limit least(batch, 100) for update skip locked)
  update deliveries d set attempts = d.attempts + 1,
    next_attempt_at = now() + interval '1 minute' * power(2, d.attempts) from due where d.id = due.id
  returning d.tenant_id, d.id $$;

revoke execute on function claim_due_tasks(int), resolve_webhook(bytea), claim_deliveries(int) from public;
grant execute on function claim_due_tasks(int), resolve_webhook(bytea), claim_deliveries(int) to app_user;
commit;
