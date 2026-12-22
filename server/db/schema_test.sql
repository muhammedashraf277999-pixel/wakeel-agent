\set ON_ERROR_STOP 1
begin;
create function pg_temp.must_fail(q text, label text) returns text language plpgsql as $$
begin
  begin execute q; exception when others then return 'ok  '||label||'  ['||sqlerrm||']'; end;
  raise exception 'NOT BLOCKED: %', label;
end $$;
create function pg_temp.chk(b boolean, label text) returns text language plpgsql as $$
begin if b is not true then raise exception 'FAILED: %', label; end if; return 'ok  '||label; end $$;
create function pg_temp.u(n int) returns uuid language sql immutable as $$ select lpad(n::text,32,'0')::uuid $$;

select pg_temp.chk(not exists(select from pg_class c join pg_attribute a on a.attrelid=c.oid and a.attname='tenant_id'
  where c.relkind='r' and c.relnamespace='public'::regnamespace and (not c.relrowsecurity or not exists(
   select from pg_index i where i.indrelid=c.oid and i.indkey[0]=a.attnum and i.indpred is null))),'every tenant table has RLS and a tenant_id-leading index');

insert into tenants(id,name,slug) values (pg_temp.u(1),'A','a'),(pg_temp.u(2),'B','b');
insert into users(id,email,name,password_hash) values (pg_temp.u(11),'a@x.co','A','h'),(pg_temp.u(12),'b@x.co','B','h');
insert into roles(id,tenant_id,name) values (pg_temp.u(21),pg_temp.u(1),'o'),(pg_temp.u(22),pg_temp.u(2),'o');
insert into memberships(id,tenant_id,user_id,role_id,status) select pg_temp.u(30+i),pg_temp.u(i),pg_temp.u(10+i),pg_temp.u(20+i),'ACTIVE' from generate_series(1,2) i;
insert into model_providers(id,tenant_id,name,base_url,api_key_enc,default_model) select pg_temp.u(40+i),pg_temp.u(i),'free','https://llm.example/v1','\x00','auto' from generate_series(1,2) i;
insert into agents(id,tenant_id,name,instructions_enc,provider_id) select pg_temp.u(50+i),pg_temp.u(i),'ag','x',pg_temp.u(40+i) from generate_series(1,2) i;
insert into tasks(id,tenant_id,agent_id,title_enc,prompt_enc,next_run_at) select pg_temp.u(60+i),pg_temp.u(i),pg_temp.u(50+i),'t','p',now() from generate_series(1,2) i;
insert into devices(id,tenant_id,user_id,kind,fingerprint_hash,approved_at) values (pg_temp.u(71),pg_temp.u(1),pg_temp.u(11),'master','\x01',now());

set local role app_user;
select pg_temp.chk((select count(*)=0 from tasks),'no tenant context sees zero rows');
select set_config('app.tenant_id',pg_temp.u(1)::text,true);
select pg_temp.chk((select count(*)=1 and min(tenant_id::text)=pg_temp.u(1)::text from tasks),'A sees only A tasks');
select pg_temp.chk((select count(*)=1 from users),'A sees only A users');
with x as (update tasks set title_enc='hacked' where id=pg_temp.u(62) returning 1) select pg_temp.chk(count(*)=0,'A cannot update B task') from x;
with x as (delete from tasks where id=pg_temp.u(62) returning 1) select pg_temp.chk(count(*)=0,'A cannot delete B task') from x;
select pg_temp.must_fail(format('insert into tasks(id,tenant_id,agent_id,title_enc,prompt_enc) values(%L,%L,%L,''1'',''1'')',pg_temp.u(99),pg_temp.u(2),pg_temp.u(52)),'A cannot insert into B');
select pg_temp.must_fail(format('insert into tasks(id,tenant_id,agent_id,title_enc,prompt_enc) values(%L,%L,%L,''1'',''1'')',pg_temp.u(99),pg_temp.u(1),pg_temp.u(52)),'A task cannot use B agent');
select pg_temp.must_fail('select password_hash from users','password hash hidden from app_user');
select pg_temp.must_fail('update tenants set status=''active''','tenant cannot activate itself');
select pg_temp.must_fail('update subscriptions set price=0','tenant cannot edit its subscription');
select pg_temp.must_fail('select * from platform_settings','platform settings hidden from tenants');
insert into sync_operations(tenant_id,idempotency_key,device_id,user_id,entity,entity_id,op,outcome) values (pg_temp.u(1),pg_temp.u(80),pg_temp.u(71),pg_temp.u(11),'tasks',pg_temp.u(61),'update','applied');
select pg_temp.must_fail(format('insert into sync_operations(tenant_id,idempotency_key,device_id,user_id,entity,entity_id,op,outcome) values (%L,%L,%L,%L,1,%L,''update'',''applied'')',pg_temp.u(1),pg_temp.u(80),pg_temp.u(71),pg_temp.u(11),pg_temp.u(61)),'replayed sync operation rejected');
insert into audit_log(id,tenant_id,action) values (pg_temp.u(90),pg_temp.u(1),'login');
select pg_temp.must_fail('delete from audit_log','audit log delete blocked for app_user');
select pg_temp.chk((select count(*)=2 from claim_due_tasks(10)),'worker claims due tasks');
select pg_temp.chk((select count(*)=0 from claim_due_tasks(10)),'claimed tasks are not claimed twice');
select pg_temp.chk((select version=2 from tasks),'version increments on update');
reset role;
set local role app_platform;
select pg_temp.chk((select count(*)=2 from tenants),'platform admin sees all tenants');
select pg_temp.must_fail('select * from tasks','platform admin cannot read customer tasks');
reset role;
select pg_temp.must_fail('update audit_log set action=1','audit log immutable even for table owner');
select pg_temp.must_fail(format('insert into devices(id,tenant_id,user_id,kind,fingerprint_hash,approved_at) values(%L,%L,%L,''master'',''\x02'',now())',pg_temp.u(72),pg_temp.u(1),pg_temp.u(11)),'only one approved master node');
delete from tenants where id=pg_temp.u(1);
select pg_temp.chk((select count(*)=1 from audit_log),'tenant deletion works and keeps audit trail');
rollback;
