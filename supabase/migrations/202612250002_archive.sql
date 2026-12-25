-- Apply once. Installing this function never clears attendance.
create table meet.registration_archive (
  saved timestamptz not null default now(),
  organiser uuid not null,
  records jsonb not null
);
alter table meet.registration_archive enable row level security;
revoke all on meet.registration_archive from public, anon, authenticated;

create function public.archive_attendance(actor uuid, expected_total integer, expected_revision integer)
returns boolean language plpgsql security definer set search_path=pg_catalog,meet as $$
declare
  state public.event_status;
  archived_count integer;
begin
  if not exists(select from meet.admins where uid=actor) then raise exception 'Forbidden'; end if;
  select * into strict state from public.event_status where id=1 for update;
  if state.opened then raise exception 'Close registration first.'; end if;
  if state.total=0 or state.total is distinct from expected_total or state.revision is distinct from expected_revision then
    raise exception 'Attendance changed. Refresh and review the count.';
  end if;
  if exists(select from meet.draws) or exists(select from meet.rounds) then
    raise exception 'Records are locked after the first draw.';
  end if;
  insert into meet.registration_archive(organiser,records)
    select actor,jsonb_agg(a order by n) from meet.alumni a
    returning jsonb_array_length(records) into archived_count;
  if archived_count is distinct from state.total then raise exception 'Archive count mismatch.'; end if;
  delete from meet.alumni;
  update public.event_status set total=0, revision=revision+1 where id=1;
  return true;
end $$;
revoke all on function public.archive_attendance(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.archive_attendance(uuid,integer,integer) to service_role;
