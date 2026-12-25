do $$ begin
 if current_setting('meet.seed_demo',true) is distinct from 'yes' or exists(select from meet.alumni) or exists(select from public.event_status where opened or total<>0 or revision<>0) then
 raise exception 'Demo seed requires an explicitly enabled empty rehearsal database';
 end if;
-- Disposable test databases only
insert into meet.alumni(n,uid,identity_key,name,dept,batch)
select i,gen_random_uuid(),'demo-'||i,'Demo Alumni '||i,(array['CSE','ECE','EEE','IT','Mechanical','Civil'])[1+i%6],2002+(i/6)%25 from generate_series(1,1500)i;
update public.event_status set total=1500,opened=true;

end $$;
