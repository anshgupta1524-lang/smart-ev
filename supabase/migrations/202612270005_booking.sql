-- Apply after 004. Existing bookings keep their IDs, times and stages.
begin;
alter table public.service_centres
 add column opens integer not null default 9 check(opens between 0 and 23),
 add column closes integer not null default 18 check(closes between 1 and 24),
 add column capacity integer not null default 1 check(capacity between 1 and 50),
 add check(opens<closes);
alter table public.service_slots add column capacity integer check(capacity between 1 and 50);
alter table public.service_bookings add column bay integer not null default 1;
alter table public.service_stage_updates add column remarks text check(length(remarks)<=2000);
drop index public.ev_slot;
create unique index ev_slot on public.service_bookings(centre_id,appointment,bay) where status not in ('Cancelled','Rejected');
create unique index ev_car_slot on public.service_bookings(vehicle_id,appointment) where status not in ('Cancelled','Rejected');

create function public.ev_slots(location_id uuid,visit_day date)
returns table(slot_time timestamptz,remaining integer)
language sql stable security definer set search_path='' as $$
 with hours as (
 select c.id,c.capacity,(visit_day+make_interval(hours=>h)) at time zone 'Asia/Kolkata' as at_time
 from public.service_centres c cross join lateral generate_series(c.opens,c.closes-1) h
 where c.id=location_id and c.active and ev_private.enabled()
 )
 select h.at_time,case when s.available=false or h.at_time<=now() then 0
 else greatest(0,coalesce(s.capacity,h.capacity)-(select count(*)::int from public.service_bookings b
 where b.centre_id=h.id and b.appointment=h.at_time and b.status not in ('Cancelled','Rejected'))) end
 from hours h left join public.service_slots s on s.centre_id=h.id and s.appointment=h.at_time order by h.at_time
$$;

create function ev_private.claim_slot() returns trigger language plpgsql security definer set search_path='' as $$
declare cap integer; local_time timestamp := new.appointment at time zone 'Asia/Kolkata';
begin
 if new.appointment<=now() or local_time<>date_trunc('hour',local_time) then raise exception 'Choose a future hourly slot'; end if;
 select coalesce(s.capacity,c.capacity) into cap from public.service_centres c
 left join public.service_slots s on s.centre_id=c.id and s.appointment=new.appointment
 where c.id=new.centre_id and c.active and coalesce(s.available,true)
 and extract(hour from local_time)>=c.opens and extract(hour from local_time)<c.closes for update of c;
 if cap is null then raise exception 'Centre closed for this slot'; end if;
 select x into new.bay from generate_series(1,cap) x where not exists(
 select 1 from public.service_bookings b where b.centre_id=new.centre_id and b.appointment=new.appointment
 and b.bay=x and b.status not in ('Cancelled','Rejected')) order by x limit 1;
 if new.bay is null then raise exception 'Slot taken. Pick another hour.'; end if;
 return new;
end $$;
revoke all on function ev_private.claim_slot() from public,anon,authenticated;
create trigger ev_claim before insert or update of appointment on public.service_bookings
 for each row execute function ev_private.claim_slot();
alter policy reserve on public.service_bookings with check (
 owner_id=auth.uid() and exists(select 1 from public.profiles where id=auth.uid() and role='owner')
 and exists(select 1 from public.service_types t where t.active and t.name=service_bookings.service)
);
create function public.ev_reschedule(job uuid,original timestamptz,replacement timestamptz)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and active and role='owner')
 or replacement is not distinct from original then raise exception 'Select a different slot'; end if;
 update public.service_bookings set appointment=replacement,status='Pending Approval',estimated_completion=null
 where id=job and owner_id=auth.uid() and appointment=original and status in ('Pending Approval','Confirmed');
 if not found then raise exception 'Booking changed or unavailable'; end if;
 insert into public.service_stage_updates(booking_id,status,remarks)
 values(job,'Rescheduled',to_char(replacement at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST');
end $$;

-- Supersede the shorter workflow so clients cannot skip approval.
revoke execute on function public.ev_advance(uuid,text,text,numeric,boolean) from authenticated;
create function public.ev_progress(job uuid,target text,tech text default null,charge numeric default null,
 settled boolean default false,note text default null,eta timestamptz default null)
returns void language plpgsql security definer set search_path='' as $$
declare b public.service_bookings; p public.profiles;
begin
 select * into strict p from public.profiles where id=auth.uid() and active;
 select * into strict b from public.service_bookings where id=job and
 ((p.role='owner' and owner_id=p.id) or (p.role='centre' and centre_id=p.centre_id)) for update;
 if target is null then raise exception 'Missing stage'; end if;
 if target='Repair approved' and (b.estimate is null or charge is distinct from b.estimate) then
  raise exception 'Estimate changed. Refresh before approval';
 end if;
 if p.role='owner' then
  if not ((b.status in ('Pending Approval','Confirmed') and target='Cancelled')
   or (b.status='Awaiting approval' and target in ('Repair approved','Revision requested'))
   or (b.status='Ready for Pickup' and target='Delivered')) then raise exception 'Invalid owner action'; end if;
 elsif not (
  (b.status='Pending Approval' and target in ('Confirmed','Rejected')) or
  (b.status='Confirmed' and target='Vehicle received') or
  (b.status='Vehicle received' and target='Inspection') or
  (b.status in ('Inspection','Revision requested') and target='Awaiting approval') or
  (b.status='Repair approved' and target='In Progress') or
  (b.status='In Progress' and target='Quality Check') or
  (b.status='Quality Check' and target='Ready for Pickup') or
  (b.status='Delivered' and target='Completed')
 ) then raise exception 'Invalid centre action'; end if;
 if target='Vehicle received' and nullif(trim(tech),'') is null then raise exception 'Technician required'; end if;
 if target='Awaiting approval' and (charge is null or charge<=0 or charge<>round(charge,2) or eta is null or eta<=now() or eta<b.appointment or nullif(trim(note),'') is null)
 then raise exception 'Enter diagnosis, positive estimate and valid delivery time'; end if;
 update public.service_bookings set status=target,
 technician=case when target='Vehicle received' then trim(tech) else technician end,
 estimate=case when target='Awaiting approval' then charge else estimate end,
 estimated_completion=case when target='Awaiting approval' then eta else estimated_completion end
 where id=job;
 insert into public.service_stage_updates(booking_id,status,remarks) values(job,target,
 case when target='Awaiting approval' then 'GBP '||charge||' · '||note else note end);
 if target='Completed' then
  if b.estimate is not null and charge is distinct from b.estimate then raise exception 'Invoice must match approved estimate'; end if;
  insert into public.service_records(booking_id) values(job);
  insert into public.invoices(booking_id,amount,paid) values(job,charge,settled);
 end if;
end $$;
revoke all on function public.ev_slots(uuid,date),public.ev_reschedule(uuid,timestamptz,timestamptz),
 public.ev_progress(uuid,text,text,numeric,boolean,text,timestamptz) from public,anon;
grant execute on function public.ev_slots(uuid,date),public.ev_reschedule(uuid,timestamptz,timestamptz),
 public.ev_progress(uuid,text,text,numeric,boolean,text,timestamptz) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('smartev-jobs','smartev-jobs',false,5242880,array['image/jpeg','image/png','image/webp']);
create function ev_private.job_photo(path text,writing boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.service_bookings b join public.profiles p on p.id=auth.uid()
 where p.active and b.id::text=split_part(path,'/',1)
 and (not writing or (split_part(path,'/',2) ~ '^[a-f0-9-]+[.](png|jpg|webp)$' and split_part(path,'/',3)='' and b.status not in ('Completed','Rejected','Cancelled')))
 and ((p.role='owner' and b.owner_id=p.id) or p.centre_id=b.centre_id))
$$;
revoke all on function ev_private.job_photo(text,boolean) from public,anon;
grant execute on function ev_private.job_photo(text,boolean) to authenticated;
create policy job_photo_read on storage.objects for select to authenticated using(bucket_id='smartev-jobs' and ev_private.job_photo(name,false));
create policy job_photo_add on storage.objects for insert to authenticated with check(bucket_id='smartev-jobs' and ev_private.job_photo(name,true));
create policy job_photo_limit on storage.objects as restrictive for all to authenticated
 using(bucket_id<>'smartev-jobs' or ev_private.job_photo(name,false))
 with check(bucket_id<>'smartev-jobs' or ev_private.job_photo(name,true));
create policy job_photo_anon on storage.objects as restrictive for all to anon using(bucket_id<>'smartev-jobs') with check(bucket_id<>'smartev-jobs');
do $$ declare t text;
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables) then
 foreach t in array array['service_bookings','service_stage_updates','service_slots'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
 execute format('alter publication supabase_realtime add table public.%I',t);
 end if;
 end loop;
 end if;
end $$;
commit;
