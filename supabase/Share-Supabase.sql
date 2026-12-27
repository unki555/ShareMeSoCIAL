begin;

create schema if not exists share_data;
revoke all on schema share_data from public, anon, authenticated;
create table if not exists share_data.servers (
  server_id text primary key,
  fingerprint text not null unique check (fingerprint ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
insert into share_data.servers(server_id, fingerprint) values
  ('share-site', 'ee0f5e7b49b761434a769adef3025a1d179ac75cf319799756ec725538f2599d')
on conflict (server_id) do nothing;

create table if not exists share_data.installation (
  id boolean primary key default true check(id),
  ready boolean not null default false,
  activated_at timestamptz
);
insert into share_data.installation(id) values (true) on conflict do nothing;

create sequence if not exists share_data.changes;
create table if not exists share_data.entries (
  kind text not null,
  record_key text not null check(length(record_key) between 1 and 200),
  payload jsonb not null,
  version bigint not null default nextval('share_data.changes'),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (kind,record_key),
  check (kind = split_part(record_key, '-', 1))
) partition by list(kind);

create table if not exists share_data.profiles partition of share_data.entries for values in ('user');
create table if not exists share_data.usernames partition of share_data.entries for values in ('handle');
create table if not exists share_data.password_hashes partition of share_data.entries for values in ('auth');
create table if not exists share_data.devices partition of share_data.entries for values in ('device');
create table if not exists share_data.sessions partition of share_data.entries for values in ('session');
create table if not exists share_data.session_lists partition of share_data.entries for values in ('sessions');
create table if not exists share_data.qr_logins partition of share_data.entries for values in ('pair');
create table if not exists share_data.settings partition of share_data.entries for values in ('prefs');
create table if not exists share_data.chats partition of share_data.entries for values in ('room');
create table if not exists share_data.message_pages partition of share_data.entries for values in ('page');
create table if not exists share_data.memberships partition of share_data.entries for values in ('list');
create table if not exists share_data.attachments partition of share_data.entries for values in ('file');
create table if not exists share_data.attachment_parts partition of share_data.entries for values in ('blob');
create table if not exists share_data.presence partition of share_data.entries for values in ('presence');
create table if not exists share_data.typing partition of share_data.entries for values in ('typing');
create table if not exists share_data.call_history partition of share_data.entries for values in ('calls');
create table if not exists share_data.call_signals partition of share_data.entries for values in ('signals');
create table if not exists share_data.stories partition of share_data.entries for values in ('story');
create table if not exists share_data.rate_limits partition of share_data.entries for values in ('limit');
create table if not exists share_data.translations partition of share_data.entries for values in ('translation');
create table if not exists share_data.owners partition of share_data.entries for values in ('owner');
create table if not exists share_data.revisions partition of share_data.entries for values in ('revision');
create table if not exists share_data.push_subscriptions partition of share_data.entries for values in ('push');
create table if not exists share_data.suspended_accounts partition of share_data.entries for values in ('suspended');

create unique index if not exists profile_username on share_data.profiles ((payload->>'handle'));
create index if not exists sessions_user on share_data.sessions ((payload->>'uid'));
create index if not exists chats_owner on share_data.chats ((payload->>'owner'));
create index if not exists chats_members on share_data.chats using gin ((payload->'members'));
create index if not exists stories_until on share_data.stories (((payload->>'until')::bigint));

create table if not exists share_data.messages (
  page_key text not null,
  slot smallint not null check(slot between 1 and 40),
  chat_id text not null,
  body jsonb not null,
  message_id text generated always as (body->>'id') stored not null,
  sender_id text generated always as (body->>'by') stored not null,
  content text generated always as (body->>'text') stored,
  sent_ms bigint generated always as ((body->>'at')::bigint) stored not null,
  primary key (page_key,slot),
  unique (chat_id, message_id) deferrable initially deferred
);
create index if not exists message_history on share_data.messages(chat_id,sent_ms desc);

create or replace view share_data.chat_members with (security_invoker=true) as
 select c.payload->>'id' as chat_id, m.id as user_id, (c.payload->'seen'->>m.id)::bigint as seen_ms
 from share_data.chats c cross join lateral jsonb_array_elements_text(c.payload->'members') as m(id);
create or replace view share_data.reactions with (security_invoker=true) as
 select m.chat_id, m.message_id, r.emoji, u.id as user_id
 from share_data.messages m cross join lateral jsonb_each(m.body->'react') r(emoji, users)
 cross join lateral jsonb_array_elements_text(r.users) u(id);
create or replace view share_data.story_views with (security_invoker=true) as
 select s.payload->>'id' as story_id, s.payload->>'by' as author_id, v.id as user_id,
        (s.payload->'likes') ? v.id as liked
 from share_data.stories s cross join lateral jsonb_array_elements_text(s.payload->'views') v(id);

do $rls$
declare t text;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'share_data' loop
    execute format('alter table share_data.%I enable row level security',t);
  end loop;
end
$rls$;
revoke all on all tables in schema share_data from public, anon, authenticated;
revoke all on all sequences in schema share_data from public, anon, authenticated;

create or replace function public.share_db_v1(p_token text, p_request jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $share$
declare
  mode text := p_request->>'mode';
  active boolean;
  rec record;
  part text;
  accepted integer;
  output jsonb;
  nowms bigint := (extract(epoch from statement_timestamp())*1000)::bigint;
begin
  if length(p_token) is distinct from 64 or not exists (
    select 1 from share_data.servers where fingerprint = encode(sha256(convert_to(p_token,'UTF8')), 'hex')
  ) then
    raise exception 'Share: invalid server' using errcode = '42501';
  end if;
  if mode in ('seed','activate','commit') then
    perform pg_advisory_xact_lock(7520038812951);
  end if;
  select ready into strict active from share_data.installation where id;
  if mode = 'status' or (active and mode in ('seed','activate')) then
    return jsonb_build_object('ready',active);
  end if;
  if mode = 'activate' then
    update share_data.installation set ready=true,activated_at=clock_timestamp() where id;
    return jsonb_build_object('ready',true);
  end if;
  if not active and mode <> 'seed' then
    raise exception 'Share: activation required';
  end if;
  if mode = 'read' then
    with requested as (
      select distinct k from jsonb_array_elements_text(p_request->'keys') as keys(k)
    ), wanted as (
      select k from requested
      union
      select prefix || (s.payload->>'uid') from requested q
      join share_data.sessions s on s.record_key=q.k
      cross join unnest(array['presence-','typing-','signals-']) as prefixes(prefix)
      union select 'revision' where exists(select 1 from requested where k like 'session-%')
    )
    select coalesce(jsonb_object_agg(w.k, jsonb_build_array(coalesce(e.version,0),
      case when e.kind='page' then (
        select coalesce(jsonb_agg(m.body order by m.slot),'[]'::jsonb) from share_data.messages m where m.page_key=w.k
      ) else e.payload end)), '{}'::jsonb)
    into output from wanted w left join share_data.entries e
      on e.kind=split_part(w.k,'-',1) and e.record_key=w.k;
    return output;
  end if;
  if mode is null or mode not in ('commit','seed','validate') then
    raise exception 'Share: unknown action';
  end if;
  if mode <> 'seed' and exists (
    select 1 from jsonb_each_text(p_request->'expected') as x(k,v)
    left join share_data.entries e on e.kind=split_part(x.k,'-',1) and e.record_key=x.k
    where coalesce(e.version,0) <> x.v::bigint
  ) then
    return jsonb_build_object('ok',false);
  end if;
  if mode = 'validate' then return jsonb_build_object('ok',true); end if;

  for rec in select key as k, value as v from jsonb_each(p_request->'writes') loop
    part := split_part(rec.k,'-',1);
    if rec.v = 'null'::jsonb then
      if mode='seed' then raise exception 'Share: invalid import'; end if;
      delete from share_data.entries where kind=part and record_key=rec.k;
    else
      insert into share_data.entries(kind,record_key,payload)
        values(part,rec.k,case when part='page' then to_jsonb(jsonb_array_length(rec.v)) else rec.v end)
      on conflict (kind,record_key) do update
        set payload=excluded.payload, version=excluded.version, updated_at=excluded.updated_at
        where mode='commit';
      get diagnostics accepted = row_count;
      if accepted=0 then continue; end if;
    end if;
    if part='page' then
      delete from share_data.messages where page_key=rec.k;
      if rec.v <> 'null'::jsonb then
        insert into share_data.messages(page_key,slot,chat_id,body)
          select rec.k, n::smallint, regexp_replace(substr(rec.k,6), '-[0-9]+$', ''), msg
          from jsonb_array_elements(rec.v) with ordinality as items(msg,n);
      end if;
    end if;
  end loop;

  if mode='commit' and random()<0.015 then
    delete from share_data.entries where kind in ('limit','pair','signals','typing','story','session')
      and (payload->>'until')::bigint < nowms - 60000;
  end if;
  return jsonb_build_object('ok',true,'ready',active);
end
$share$;
revoke all on function public.share_db_v1(text,jsonb) from public, anon, authenticated;
grant execute on function public.share_db_v1(text,jsonb) to anon;

notify pgrst, 'reload schema';
commit;
select 'Share → Supabase OK' as result;

