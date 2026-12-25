-- Run manually in the intended empty production project after adding organisers.
-- Read this preflight result first. Do not run in a project with any entries.
select (select count(*) from meet.alumni) registrations,
       (select count(*) from meet.alumni where identity_key like 'demo-%') demo_rows,
       (select count(*) from meet.draws) gifts,
       total as last_number, opened from public.event_status where id=1;

do $init$
declare
  confirmation text := 'NOT CONFIRMED';
  state public.event_status;
begin
  if confirmation <> 'OPEN EMPTY SKCET 2026' then
    raise exception 'Explicit confirmation required';
  end if;
  select * into strict state from public.event_status where id=1 for update;
  lock table meet.alumni, meet.draws, meet.rounds in share row exclusive mode;
  if state.opened or state.total is distinct from 0 or state.revision is distinct from 0
     or exists(select from meet.alumni) or exists(select from meet.draws)
     or exists(select from meet.rounds) then
    raise exception 'Not a fresh event. No changes made';
  end if;
  if not exists(select from meet.admins) then raise exception 'Add an organiser first'; end if;
  alter table meet.alumni add constraint production_no_demo check (identity_key not like 'demo-%');
  update public.event_status set opened=true, revision=revision+1 where id=1;
end $init$;
