create schema meet;
revoke all on schema meet from public;
create table meet.admins(uid uuid primary key);
create table public.event_status(id int primary key check(id=1), opened boolean default false, total int default 0, revision int default 0);
insert into public.event_status(id) values(1);
alter table public.event_status enable row level security;
revoke all on public.event_status from anon,authenticated;
grant select on public.event_status to anon,authenticated;
create policy visible on public.event_status for select using(true);
alter publication supabase_realtime add table public.event_status;

create table meet.alumni(
 n int primary key, uid uuid unique not null, identity_key text unique not null,
 name text not null check(length(name) between 2 and 80),
 dept text not null check(length(dept) between 2 and 60),
 batch integer not null check(batch between 1998 and 2026),
 arrived timestamptz default now());
create table meet.draws(
 id int generated always as identity primary key, roster int[] not null,
 secret text not null, commitment text not null, winner int unique references meet.alumni,
 started timestamptz default now());
create unique index single_active on meet.draws ((true)) where winner is null;
create table meet.rounds(draw int references meet.draws, step int, survivors int[], primary key(draw,step));
alter table meet.admins enable row level security;
alter table meet.alumni enable row level security;
alter table meet.draws enable row level security;
alter table meet.rounds enable row level security;

create view meet.tickets as select n,name,dept,batch,arrived from meet.alumni;

-- Deterministic partial Fisher-Yates. Reject the short tail of the uint32 range.
create function meet.pick(pool int[], secret text, step int) returns int[]
language plpgsql immutable as $$
declare size int:=cardinality(pool); keep int:=case when size<=3 then 1 else greatest(3,(size+2)/3) end;
 counter int:=0; r bigint; j int; span int; tmp int;
begin
 for i in 1..keep loop
  span:=size-i+1;
  loop
   r:=('x'||left(encode(sha256(convert_to(secret||':'||step||':'||counter,'UTF8')),'hex'),8))::bit(32)::bigint;
   counter:=counter+1;
   exit when r < 4294967296 - 4294967296 % span;
  end loop;
  j:=i+r%span;
  tmp:=pool[i]; pool[i]:=pool[j]; pool[j]:=tmp;
 end loop;
 return pool[1:keep];
end $$;

create view meet.results as select d.id,roster,commitment,started,
 case when winner is not null then secret end seed,
 (select to_jsonb(t)-'arrived' from meet.tickets t where t.n=d.winner) winner,
 coalesce((select jsonb_agg(survivors order by step) from meet.rounds where draw=d.id),'[]') rounds
 from meet.draws d;

create function public.meet_api(op text, actor uuid default null, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog,meet as $$
declare s public.event_status; d meet.draws; nums int[]; k int; token text;
begin
 if op='live' then return (select to_jsonb(r) from results r order by id desc limit 1); end if;
 if op='history' then return (select coalesce(jsonb_agg(r order by id desc),'[]') from results r where seed is not null); end if;
 if actor is null then raise exception 'Unauthorized'; end if;
 if op='ticket' then return (select to_jsonb(t) from tickets t join alumni a using(n) where a.uid=actor); end if;
 if op not in ('register') and not exists(select from admins where uid=actor) then raise exception 'Forbidden'; end if;
 if op='host' then return '[]'; end if;
 if op='list' then return (select coalesce(jsonb_agg(t order by n desc),'[]') from tickets t); end if;
 select * into s from public.event_status where id=1 for update;
 select * into d from draws where winner is null;
 if op='register' then
  if not s.opened or d.id is not null then raise exception 'Registration closed'; end if;
  k:=s.total+1;
  insert into alumni(n,uid,identity_key,name,dept,batch) values(k,actor,payload->>'key',trim(payload->>'name'),payload->>'dept',(payload->>'batch')::int);
  update public.event_status set total=k;
  return (select to_jsonb(t) from tickets t where n=k);
 elsif op='advance' then
  if d.id is null or d.id is distinct from (payload->>'id')::int then raise exception 'Draw changed'; end if;
  select step,survivors into k,nums from rounds where draw=d.id order by step desc limit 1;
  k:=coalesce(k,0);
  if k is distinct from (payload->>'step')::int then raise exception 'Round changed'; end if;
  nums:=meet.pick(coalesce(nums,d.roster),d.secret,k+1);
  insert into rounds values(d.id,k+1,nums);
  if cardinality(nums)=1 then update draws set winner=nums[1] where id=d.id; end if;
 elsif d.id is not null then raise exception 'Draw locked';
 elsif op='freeze' then
  if (payload->>'previous')::int is distinct from (select coalesce(max(id),0) from draws) then raise exception 'Draw changed'; end if;
  select array_agg(n order by n) into nums from alumni where not exists(select from draws where winner=n);
  if nums is null then raise exception 'No eligible tickets'; end if;
  token:=payload->>'secret';
  insert into draws(roster,secret,commitment) values(nums,token,encode(sha256(convert_to(token||':'||array_to_string(nums,','),'UTF8')),'hex'));
  update public.event_status set opened=false;
 elsif op in ('open','close') then update public.event_status set opened=(op='open');
 else raise exception 'Unknown action'; end if;
 update public.event_status set revision=revision+1;
 return 'true';
end $$;
revoke all on function public.meet_api(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.meet_api(text,uuid,jsonb) to service_role;
