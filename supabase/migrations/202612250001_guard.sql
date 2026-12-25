-- One event per isolated Supabase project. Keep existing ticket and winner FKs.
alter table public.event_status add column event_id text not null default 'skcet-2026'
 check(event_id='skcet-2026'), add unique(event_id);
alter table meet.alumni add column event_id text not null default 'skcet-2026'
 references public.event_status(event_id), add unique(event_id,n), add unique(event_id,identity_key);
alter table meet.draws add column event_id text not null default 'skcet-2026'
 references public.event_status(event_id);
create index alumni_lookup on meet.alumni(event_id,dept,batch,lower(name));
create table meet.request_limits(subject uuid primary key, starts timestamptz not null, hits int not null);
alter table meet.request_limits enable row level security;
-- Rename and move the original implementation out of the exposed schema.
alter function public.meet_api(text,uuid,jsonb) set schema meet;
alter function meet.meet_api(text,uuid,jsonb) rename to core;
revoke all on function meet.core(text,uuid,jsonb) from public,anon,authenticated,service_role;

create function public.meet_api(op text, actor uuid default null, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog,meet as $$
declare
 existing meet.alumni;
 hits_now int;
 event_key constant text:='skcet-2026';
 result jsonb;
 state public.event_status;
begin
 if op='health' then
   return (select to_jsonb(count(*)=1) from public.event_status where event_id=event_key);
 end if;
 if payload->>'hosted'='true' and op in ('open','register','assist','freeze','advance') and not exists(
   select from pg_constraint where conrelid='meet.alumni'::regclass
    and conname='production_no_demo' and convalidated
 ) then raise exception 'Event initialization required'; end if;
 if op='assist' then
   if not exists(select from admins where uid=actor) then raise exception 'Forbidden'; end if;
   actor:=left(payload->>'key',32)::uuid;
   op:='register';
 end if;
 if op='list' and payload ? 'after' then
   if not exists(select from admins where uid=actor) then raise exception 'Forbidden'; end if;
   return (select coalesce(jsonb_agg(t order by n desc),'[]') from tickets t where n>(payload->>'after')::int);
 end if;
 if op in ('ticket','register') and actor is not null then
   -- Per opaque credential, never by the shared campus IP.
   insert into request_limits as l values(actor,now(),1)
    on conflict(subject) do update set
    starts=case when l.starts<now()-interval '1 minute' then now() else l.starts end,
    hits=case when l.starts<now()-interval '1 minute' then 1 else least(100,l.hits+1) end
    returning hits into hits_now;
   if hits_now>60 then return '{"limited":true}'::jsonb; end if;
 end if;
 if op='register' then
   if actor is null or coalesce(payload->>'key','')='' then raise exception 'Unauthorized'; end if;
   select * into existing from alumni where event_id=event_key and uid=actor;
   if found then
     if existing.identity_key<>payload->>'key' then raise exception 'Credential mismatch'; end if;
     return meet.core('ticket',actor,'{}');
   end if;
   select * into strict state from public.event_status where event_id=event_key for update;
   if not state.opened or exists(select from draws where winner is null) then raise exception 'Registration closed'; end if;
   insert into alumni(event_id,n,uid,identity_key,name,dept,batch)
     values(event_key,state.total+1,actor,payload->>'key',trim(payload->>'name'),payload->>'dept',(payload->>'batch')::int);
   update public.event_status set total=state.total+1 where event_id=event_key;
   return meet.core('ticket',actor,'{}');
 end if;
 result:=meet.core(op,actor,payload);
 return result;
end $$;
revoke all on function public.meet_api(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.meet_api(text,uuid,jsonb) to service_role;
