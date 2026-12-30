-- SmartEV core upgrade. Run once in SQL Editor after 001 and 002.
-- Back up the database first. Do not run the individual 003-009 scripts afterwards.
begin;
set local lock_timeout='5s';
do $guard$
begin
 if to_regclass('public.documents') is null or to_regprocedure('public.ev_write_limit()') is null
 or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='email_alerts') then
   raise exception 'Missing foundation objects. Verify migrations 001 and 002.';
 end if;
 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='active')
 or to_regclass('public.portal_settings') is not null then
   raise exception 'Upgrade already started or applied. Check schema before proceeding.';
 end if;
end $guard$;
-- 202612270003_identity.sql
-- Apply once after 002. Existing profiles stay active.

alter table public.profiles add column active boolean not null default true;
create schema ev_private;
revoke all on schema ev_private from public,anon,authenticated;
grant usage on schema ev_private to authenticated;

create or replace function public.ev_profile() returns trigger language plpgsql security definer set search_path='' as $$
declare mobile text := trim(new.raw_user_meta_data->>'phone');
begin
 insert into public.profiles(id,full_name,phone)
 values(new.id,nullif(left(trim(new.raw_user_meta_data->>'full_name'),100),''),
 case when mobile ~ '^[+]?[0-9]{7,15}$' then mobile end)
 on conflict do nothing;
 return new;
end $$;

create function ev_private.enabled() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and active)
$$;
revoke all on function ev_private.enabled() from public,anon;
grant execute on function ev_private.enabled() to authenticated;

-- Keep self-read for the disabled screen, but stop changes and all business data access.
create policy profile_enabled on public.profiles as restrictive for update to authenticated
 using(active) with check(active);
do $$ declare t text;
begin
 foreach t in array array['vehicles','service_centres','service_bookings','service_stage_updates','service_records','invoices',
 'technicians','service_types','service_slots','inspection_reports','invoice_items','payments','maintenance_schedules',
 'notifications','support_tickets','reviews','documents','audit_logs'] loop
 execute format('create policy account_enabled on public.%I as restrictive for all to authenticated using ((select ev_private.enabled())) with check ((select ev_private.enabled()))',t);
 end loop;
end $$;
create policy ev_storage_enabled on storage.objects as restrictive for all to authenticated
 using(bucket_id <> 'smartev-private' or (select ev_private.enabled()))
 with check(bucket_id <> 'smartev-private' or (select ev_private.enabled()));

-- Security-definer operations also need the account check.
alter function public.ev_advance(uuid,text,text,numeric,boolean) set schema ev_private;
alter function public.ev_reply(uuid,text) set schema ev_private;
revoke all on function ev_private.ev_advance(uuid,text,text,numeric,boolean),ev_private.ev_reply(uuid,text) from public,anon,authenticated;
create function public.ev_advance(job uuid,target text,tech text default null,charge numeric default null,settled boolean default false)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not ev_private.enabled() then raise exception 'Account disabled'; end if;
 perform ev_private.ev_advance(job,target,tech,charge,settled);
end $$;
create function public.ev_reply(ticket uuid,answer text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not ev_private.enabled() then raise exception 'Account disabled'; end if;
 perform ev_private.ev_reply(ticket,answer);
end $$;
create or replace function public.ev_my_vehicles() returns setof public.vehicles
language sql stable security definer set search_path='' as $$
 select v.* from public.vehicles v where v.owner_id=auth.uid() and ev_private.enabled()
$$;

create function ev_private.audit_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (old.role,old.centre_id,old.active) is distinct from (new.role,new.centre_id,new.active) then
 insert into public.audit_logs(actor_id,action,subject_id) values(
 coalesce(auth.uid(),'00000000-0000-0000-0000-000000000000'::uuid),
 jsonb_build_object('event','access','from',jsonb_build_array(old.role,old.centre_id,old.active),
 'to',jsonb_build_array(new.role,new.centre_id,new.active))::text,new.id);
 end if;
 return new;
end $$;
revoke all on function ev_private.audit_profile() from public,anon,authenticated;
create trigger ev_access_audit after update on public.profiles for each row execute function ev_private.audit_profile();

-- Admin creation remains restricted to the SQL Editor. Cannot change another admin.
create function public.ev_manage_account(subject uuid,new_role text,centre uuid,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and active and role='admin')
 or subject=auth.uid() or new_role not in ('owner','centre') then raise exception 'Not permitted'; end if;
 update public.profiles set role=new_role,centre_id=centre,active=enabled where id=subject and role<>'admin';
 if not found then raise exception 'Account unavailable'; end if;
end $$;
create function public.ev_deactivate() returns void language plpgsql security definer set search_path='' as $$
begin
 update public.profiles set active=false where id=auth.uid() and active and role='owner';
 if not found then raise exception 'Active owner required'; end if;
end $$;
revoke all on function public.ev_advance(uuid,text,text,numeric,boolean), public.ev_reply(uuid,text),
 public.ev_manage_account(uuid,text,uuid,boolean),public.ev_deactivate() from public,anon;
grant execute on function public.ev_advance(uuid,text,text,numeric,boolean), public.ev_reply(uuid,text),
 public.ev_manage_account(uuid,text,uuid,boolean),public.ev_deactivate() to authenticated;


-- 202612270004_vehicles.sql
-- Apply once after migration 003.

create index ev_vehicle_documents on public.documents(vehicle_id);
create index ev_vehicle_schedules on public.maintenance_schedules(vehicle_id);
grant insert(vin,model_year,purchase_date,warranty_until,battery_warranty_until,insurance_until,odometer_km,battery_kwh,battery_health)
 on public.vehicles to authenticated;

create function ev_private.check_vehicle() returns trigger language plpgsql set search_path='' as $$
begin
 if new.purchase_date > (now() at time zone 'Asia/Kolkata')::date then
   raise exception 'Purchase date cannot be in the future';
 end if;
 if new.battery_warranty_until < new.purchase_date or new.insurance_until < new.purchase_date then
   raise exception 'Expiry cannot precede purchase';
 end if;
 if tg_op='UPDATE' and old.odometer_km is not null and (new.odometer_km is null or new.odometer_km<old.odometer_km) then
   raise exception 'Odometer cannot decrease';
 end if;
 return new;
end $$;
revoke all on function ev_private.check_vehicle() from public,anon,authenticated;
create trigger ev_validate_vehicle before insert or update on public.vehicles
 for each row execute function ev_private.check_vehicle();

create function public.ev_delete_vehicle(vehicle uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and active and role='owner') then
  raise exception 'Active owner required';
 end if;
 perform 1 from public.vehicles where id=vehicle and owner_id=auth.uid() for update;
 if not found then raise exception 'Vehicle unavailable'; end if;
 update public.profiles set default_vehicle_id=null where id=auth.uid() and default_vehicle_id=vehicle;
 delete from public.vehicles where id=vehicle and owner_id=auth.uid();
exception when foreign_key_violation then
 raise exception 'Linked bookings, maintenance or documents prevent deletion';
end $$;
revoke all on function public.ev_delete_vehicle(uuid) from public,anon;
grant execute on function public.ev_delete_vehicle(uuid) to authenticated;


-- 202612270005_booking.sql
-- Apply after 004. Existing bookings keep their IDs, times and stages.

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


-- 202612270006_centre.sql
-- Apply after 005. Keep the existing booking workflow as the transition authority.

alter table public.service_centres add column rates jsonb not null default '{}'::jsonb;
create function ev_private.valid_rates(prices jsonb) returns boolean language sql immutable set search_path='' as $$
 select jsonb_typeof(prices)='object' and not exists(
 select 1 from jsonb_each(prices) where length(key) not between 1 and 100 or
 jsonb_typeof(value)<>'number' or value::numeric not between 0 and 99999999 or round(value::numeric,2)<>value::numeric)
$$;
alter table public.service_centres add check(ev_private.valid_rates(rates));
grant update(name,address,phone,opens,closes,capacity,rates) on public.service_centres to authenticated;
create policy edit_centre on public.service_centres for update to authenticated
 using(id=(select centre_id from public.profiles where id=auth.uid() and role='centre' and active))
 with check(id=(select centre_id from public.profiles where id=auth.uid() and role='centre' and active) and length(trim(name)) between 1 and 100);
create unique index ev_busy_technician on public.service_bookings(technician_id)
 where technician_id is not null and status in ('Vehicle received','Inspection','Awaiting approval','Revision requested','Repair approved','In Progress','Quality Check');
alter table public.inspection_reports add column parts jsonb not null default '[]'::jsonb;
revoke insert(booking_id,centre_id,findings) on public.inspection_reports from authenticated;

create function public.ev_contacts() returns table(booking_id uuid,customer text,phone text)
language sql stable security definer set search_path='' as $$
 select b.id,o.full_name,o.phone from public.profiles p
 join public.service_bookings b on b.centre_id=p.centre_id
 join public.profiles o on o.id=b.owner_id
 where p.id=auth.uid() and p.active and p.role='centre' and b.status not in ('Rejected','Cancelled','Completed')
$$;

create function public.ev_collect(job uuid) returns void language plpgsql security definer set search_path='' as $$
declare total numeric;
begin
 update public.invoices i set paid=true where i.booking_id=job and not i.paid
 and exists(select 1 from public.service_bookings b join public.profiles p on p.centre_id=b.centre_id
 where b.id=job and p.id=auth.uid() and p.role='centre' and p.active)
 returning i.amount into total;
 if not found then raise exception 'Payment unavailable or already recorded'; end if;
 insert into public.payments(booking_id,provider_reference,amount,status) values(job,'manual-'||job,total,'paid');
 insert into public.audit_logs(actor_id,action,subject_id) values(auth.uid(),'manual_payment',job);
end $$;

alter function public.ev_progress(uuid,text,text,numeric,boolean,text,timestamptz) set schema ev_private;
revoke all on function ev_private.ev_progress(uuid,text,text,numeric,boolean,text,timestamptz) from public,anon,authenticated;
create function public.ev_work(job uuid,target text,worker uuid default null,charge numeric default null,
 settled boolean default false,note text default null,eta timestamptz default null,parts jsonb default '[]')
returns void language plpgsql security definer set search_path='' as $$
declare b public.service_bookings; worker_name text; lines jsonb; subtotal numeric:=0; item record;
begin
 select * into strict b from public.service_bookings where id=job and exists(
 select 1 from public.profiles p where p.id=auth.uid() and p.active and
 ((p.role='centre' and p.centre_id=service_bookings.centre_id) or (p.role='owner' and p.id=service_bookings.owner_id))) for update;
 if target='Vehicle received' then
  select name into worker_name from public.technicians where id=worker and centre_id=b.centre_id and available for update;
  if worker_name is null then raise exception 'Select an available technician'; end if;
  update public.service_bookings set technician_id=worker where id=job;
 end if;
 if target='Ready for Pickup' and nullif(trim(note),'') is null then raise exception 'Quality check notes required'; end if;
 if target='Awaiting approval' then
  if parts is null or jsonb_typeof(parts)<>'array' or jsonb_array_length(parts)>30 then raise exception 'Invalid parts'; end if;
  for item in select * from jsonb_to_recordset(parts) as x(description text,quantity integer,unit_price numeric) loop
   if nullif(trim(item.description),'') is null or length(item.description)>200 or item.quantity is null
    or item.quantity not between 1 and 100000 or item.unit_price is null or item.unit_price not between 0 and 99999999
    or round(item.unit_price,2)<>item.unit_price then raise exception 'Invalid part details'; end if;
   subtotal:=subtotal+item.quantity*item.unit_price;
  end loop;
  if subtotal>charge then raise exception 'Parts exceed estimate'; end if;
  insert into public.inspection_reports(booking_id,centre_id,findings,parts) values(job,b.centre_id,note,parts)
   on conflict(booking_id) do update set findings=excluded.findings,parts=excluded.parts,created_at=now();
 end if;
 perform ev_private.ev_progress(job,target,worker_name,charge,false,note,eta);
 if target='Completed' then
  select r.parts into lines from public.inspection_reports r where r.booking_id=job;
  insert into public.invoice_items(booking_id,description,quantity,unit_price)
  select job,x.description,x.quantity,x.unit_price from jsonb_to_recordset(coalesce(lines,'[]')) as x(description text,quantity integer,unit_price numeric);
  select coalesce(sum(quantity*unit_price),0) into subtotal from public.invoice_items where booking_id=job;
  if charge>subtotal then
   insert into public.invoice_items(booking_id,description,quantity,unit_price) values(job,'Service and labour',1,charge-subtotal);
  end if;
  if settled then perform public.ev_collect(job); end if;
 end if;
end $$;
revoke all on function public.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb),public.ev_collect(uuid),public.ev_contacts() from public,anon;
grant execute on function public.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb),public.ev_collect(uuid),public.ev_contacts() to authenticated;


-- 202612270007_admin.sql
-- Apply once after 006. Do not infer creation dates for pre-existing records.

do $$ declare t text;
begin
 foreach t in array array['profiles','vehicles','service_centres','technicians'] loop
  execute format('alter table public.%I add column created_at timestamptz',t);
  execute format('alter table public.%I alter column created_at set default now()',t);
 end loop;
end $$;
create table public.portal_settings(
 singleton boolean primary key default true check(singleton),
 booking_open boolean not null default true,
 announcement text not null default '' check(length(announcement)<=300)
);
insert into public.portal_settings default values;
alter table public.portal_settings enable row level security;
revoke all on public.portal_settings from public,anon,authenticated;
grant select on public.portal_settings to authenticated;
create policy view_settings on public.portal_settings for select to authenticated using(ev_private.enabled());
create policy booking_switch on public.service_bookings as restrictive for insert to authenticated
 with check(exists(select 1 from public.portal_settings where booking_open));

create function ev_private.require_admin() returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and active and role='admin')
 then raise exception 'Administrator required'; end if;
end $$;
revoke all on function ev_private.require_admin() from public,anon,authenticated;

-- Directory intentionally excludes email credentials, addresses and private vehicle details.
create function public.ev_directory() returns table(id uuid,full_name text,phone text,role text,centre_id uuid,active boolean,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform ev_private.require_admin();
 return query select p.id,p.full_name,p.phone,p.role,p.centre_id,p.active,p.created_at from public.profiles p order by p.full_name,p.id;
end $$;
create policy admin_vehicle_summary on public.vehicles for select to authenticated using(
 exists(select 1 from public.profiles where id=auth.uid() and active and role='admin')
);

create function public.ev_admin_profile(subject uuid,display_name text,mobile text,new_role text,centre uuid,enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform ev_private.require_admin();
 perform public.ev_manage_account(subject,new_role,centre,enabled);
 update public.profiles set full_name=nullif(trim(display_name),''),phone=nullif(trim(mobile),'') where id=subject;
 insert into public.audit_logs(actor_id,action,subject_id) values(auth.uid(),'profile_updated',subject);
end $$;

create function public.ev_admin_centre(subject uuid,title text,street text,mobile text,enabled boolean,
 opening integer,closing integer,bays integer,prices jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform ev_private.require_admin();
 if nullif(trim(title),'') is null or length(trim(title))>100 then raise exception 'Invalid centre name'; end if;
 if subject is null then
  insert into public.service_centres(name,address,phone,active,opens,closes,capacity,rates)
  values(trim(title),street,nullif(trim(mobile),''),enabled,opening,closing,bays,prices) returning id into result;
 else
  update public.service_centres set name=trim(title),address=street,phone=nullif(trim(mobile),''),
   active=enabled,opens=opening,closes=closing,capacity=bays,rates=prices where id=subject returning id into result;
  if not found then raise exception 'Unknown centre'; end if;
 end if;
 insert into public.audit_logs(actor_id,action,subject_id) values(auth.uid(),
 case when subject is null then 'centre_created' when enabled then 'centre_updated_active' else 'centre_disabled' end,result);
 return result;
end $$;
create function public.ev_admin_settings(accepting boolean,message text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform ev_private.require_admin();
 update public.portal_settings set booking_open=accepting,announcement=trim(message) where singleton;
 insert into public.audit_logs(actor_id,action,subject_id) values(auth.uid(),
 case when accepting then 'settings_bookings_open' else 'settings_bookings_paused' end,auth.uid());
end $$;
revoke all on function public.ev_directory(),public.ev_admin_profile(uuid,text,text,text,uuid,boolean),
 public.ev_admin_centre(uuid,text,text,text,boolean,integer,integer,integer,jsonb),public.ev_admin_settings(boolean,text)
 from public,anon;
grant execute on function public.ev_directory(),public.ev_admin_profile(uuid,text,text,text,uuid,boolean),
 public.ev_admin_centre(uuid,text,text,text,boolean,integer,integer,integer,jsonb),public.ev_admin_settings(boolean,text)
 to authenticated;


-- 202612270008_aftercare.sql
-- Apply after 007. Notification delivery to external providers is opt-in.

alter table public.profiles add column avatar_path text check(
 avatar_path ~ '^[0-9a-f-]+/avatar_[0-9a-f-]+[.](png|jpg|webp)$' and split_part(avatar_path,'/',1)=id::text);
grant update(avatar_path) on public.profiles to authenticated;
alter table public.maintenance_schedules add column due_km integer check(due_km between 1 and 2147483647);
grant insert(due_km),update(due_km) on public.maintenance_schedules to authenticated;
alter table public.notifications add column schedule_id uuid references public.maintenance_schedules on delete cascade unique;
create table ev_private.email_queue(
 notification_id uuid primary key references public.notifications on delete cascade,
 status text not null default 'pending' check(status in ('pending','sent','failed','skipped')),
 attempts integer not null default 0 check(attempts>=0),queued_at timestamptz not null default now()
);
revoke all on ev_private.email_queue from public,anon,authenticated;

create function ev_private.aftercare() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid; content text;
begin
 if tg_table_name='notifications' then
  if exists(select 1 from public.profiles where id=new.recipient_id and active and email_alerts) then
   insert into ev_private.email_queue(notification_id) values(new.id);
  end if;
  return new;
 elsif tg_table_name='profiles' then
  if not new.email_alerts or not new.active then
   update ev_private.email_queue set status='skipped' where status='pending' and notification_id in
    (select id from public.notifications where recipient_id=new.id);
  end if;
  return new;
 elsif tg_table_name='service_bookings' then
  recipient:=new.owner_id;
  content:=new.service||' · '||new.status||' · '||to_char(new.appointment at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST';
 elsif tg_table_name='support_tickets' then
  recipient:=new.owner_id;
  content:='Support replied to ticket '||left(new.id::text,8);
 elsif tg_table_name='invoices' then
  select owner_id into recipient from public.service_bookings where id=new.booking_id;
  content:=(case when new.paid then 'Payment received' else 'Invoice issued' end)||' · GBP '||new.amount;
 elsif tg_table_name='maintenance_schedules' then
  delete from public.notifications where schedule_id=new.id;
  return new;
 end if;
 insert into public.notifications(recipient_id,message) values(recipient,content);
 return new;
end $$;
revoke all on function ev_private.aftercare() from public,anon,authenticated;
create trigger booking_event after insert or update of status,appointment on public.service_bookings for each row execute function ev_private.aftercare();
create trigger invoice_event after insert or update of paid on public.invoices for each row execute function ev_private.aftercare();
create trigger reply_event after update of reply on public.support_tickets for each row execute function ev_private.aftercare();
create trigger maintenance_event after update of title,due_date,due_km,completed_at on public.maintenance_schedules for each row execute function ev_private.aftercare();
create trigger queue_event after insert on public.notifications for each row execute function ev_private.aftercare();
create trigger email_opt_out after update of email_alerts,active on public.profiles for each row execute function ev_private.aftercare();

create function public.ev_reminders() returns void language sql security definer set search_path='' as $$
 insert into public.notifications(recipient_id,message,schedule_id)
 select m.owner_id,v.registration||' · '||m.title||' · due '||m.due_date||coalesce(' or '||m.due_km||' km',''),m.id
 from public.maintenance_schedules m join public.vehicles v on v.id=m.vehicle_id
 where m.owner_id=auth.uid() and ev_private.enabled() and m.completed_at is null
 and (m.due_date<=(now() at time zone 'Asia/Kolkata')::date+7 or m.due_km<=v.odometer_km)
 on conflict(schedule_id) do nothing
$$;
revoke all on function public.ev_reminders() from public,anon;
grant execute on function public.ev_reminders() to authenticated;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables)
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications')
 then alter publication supabase_realtime add table public.notifications; end if;
end $$;


-- 202612270009_billing.sql
-- Apply after 008. No historic conversion. Each booking snapshots its centre currency.

alter table public.service_centres add column currency text not null default 'GBP' check(currency in ('GBP','INR'));
alter table public.service_bookings add column currency text not null default 'GBP' check(currency in ('GBP','INR')),
 add column discount numeric(10,2) not null default 0 check(discount between 0 and 99999999),
 add column tax_rate numeric(5,2) not null default 0 check(tax_rate between 0 and 100);
alter table public.invoices add column invoice_no bigint generated always as identity unique,
 add column currency text not null default 'GBP', add column discount numeric(10,2) not null default 0,
 add column tax_amount numeric(10,2) not null default 0, add column tax_rate numeric(5,2) not null default 0;
alter table public.payments add column currency text not null default 'GBP';
create function ev_private.ev_currency() returns trigger language plpgsql security definer set search_path='' as $$
declare b public.service_bookings;
begin
 if tg_table_name='service_bookings' then
  select c.currency into new.currency from public.service_centres c where id=new.centre_id;
 elsif tg_table_name='service_stage_updates' then
  if new.status='Awaiting approval' then
    new.remarks:=regexp_replace(new.remarks,'^GBP ',(select currency||' ' from public.service_bookings where id=new.booking_id));
  end if;
 else
  select * into strict b from public.service_bookings where id=new.booking_id;
  new.currency:=b.currency;
  if tg_table_name='invoices' then
   new.discount:=b.discount;
   new.tax_rate:=b.tax_rate;
   new.tax_amount:=round(new.amount*b.tax_rate/(100+b.tax_rate),2);
  end if;
 end if;
 return new;
end $$;
revoke all on function ev_private.ev_currency() from public,anon,authenticated;
create trigger ev_currency before insert on public.service_bookings for each row execute function ev_private.ev_currency();
create trigger ev_currency before insert on public.service_stage_updates for each row execute function ev_private.ev_currency();
create trigger ev_currency before insert on public.invoices for each row execute function ev_private.ev_currency();
create trigger ev_currency before insert on public.payments for each row execute function ev_private.ev_currency();

-- Preserve the approved total. GST is included in the quote, not added again.
alter function public.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb) set schema ev_private;
revoke all on function ev_private.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb) from public,anon,authenticated;
create function public.ev_work(job uuid,target text,worker uuid default null,charge numeric default null,
 settled boolean default false,note text default null,eta timestamptz default null,parts jsonb default '[]',
 rebate numeric default 0,tax numeric default 0) returns void language plpgsql security definer set search_path='' as $$
declare b public.service_bookings; adjustment numeric; remaining numeric; subtotal numeric;
begin
 select * into strict b from public.service_bookings where id=job and exists(
 select 1 from public.profiles p where p.id=auth.uid() and p.active and
 ((p.role='centre' and p.centre_id=service_bookings.centre_id) or (p.role='owner' and p.id=service_bookings.owner_id))) for update;
 if target='Awaiting approval' then
  if tax is null or rebate is null or tax not between 0 and 100 or rebate<0 or rebate<>round(rebate,2)
    or tax<>round(tax,2) or (tax>0 and b.currency<>'INR') then raise exception 'Invalid discount or tax rate'; end if;
  select coalesce(sum(quantity*unit_price),0) into subtotal from jsonb_to_recordset(parts) as x(quantity integer,unit_price numeric);
  if charge-round(charge*tax/(100+tax),2)+rebate<subtotal then raise exception 'Parts exceed pre-tax subtotal'; end if;
  update public.service_bookings set discount=rebate,tax_rate=tax where id=job;
 end if;
 perform ev_private.ev_work(job,target,worker,charge,settled,note,eta,parts);
 if target='Completed' then
  select discount-tax_amount into adjustment from public.invoices where booking_id=job;
  if adjustment<>0 then
   select coalesce(sum(quantity*unit_price),0) into subtotal from jsonb_to_recordset(
    coalesce((select r.parts from public.inspection_reports r where booking_id=job),'[]')) as x(quantity integer,unit_price numeric);
   remaining:=charge+adjustment-subtotal;
   if charge>subtotal then
    update public.invoice_items set unit_price=remaining where booking_id=job and id=(
     select id from public.invoice_items where booking_id=job and description='Service and labour'
     and quantity=1 and unit_price=charge-subtotal limit 1);
   elsif remaining>0 then
    insert into public.invoice_items(booking_id,description,quantity,unit_price) values(job,'Service and labour',1,remaining);
   end if;
  end if;
 end if;
end $$;
revoke all on function public.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb,numeric,numeric) from public,anon;
grant execute on function public.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb,numeric,numeric) to authenticated;

-- Format invoice alerts with the currency on the saved invoice.
create function ev_private.billing_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.notifications(recipient_id,message)
 select owner_id,(case when new.paid then 'Payment received' else 'Invoice issued' end)||' · '||new.currency||' '||new.amount
 from public.service_bookings where id=new.booking_id;
 return new;
end $$;
revoke all on function ev_private.billing_notice() from public,anon,authenticated;
drop trigger invoice_event on public.invoices;
create trigger invoice_event after insert or update of paid on public.invoices for each row execute function ev_private.billing_notice();

create function public.ev_indian_centre(title text,street text,mobile text,enabled boolean,opening integer,closing integer,bays integer,prices jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 result:=public.ev_admin_centre(null,title,street,mobile,enabled,opening,closing,bays,prices);
 update public.service_centres set currency='INR' where id=result;
 return result;
end $$;
revoke all on function public.ev_indian_centre(text,text,text,boolean,integer,integer,integer,jsonb) from public,anon;
grant execute on function public.ev_indian_centre(text,text,text,boolean,integer,integer,integer,jsonb) to authenticated;


notify pgrst, 'reload schema';
commit;
-- Read-only migration indicators. These do not prove all policies or grants are present.
with expected(phase,object_name) as (values
 ('001','service_bookings.id'),('002','documents.vehicle_id'),
 ('003','profiles.active'),('004','ev_vehicle_documents'),('005','service_centres.capacity'),
 ('006','service_centres.rates'),('007','portal_settings.singleton'),
 ('008','profiles.avatar_path'),('009','service_bookings.currency'),
 ('010 optional','checkout_orders.order_id'),('011 optional','invoices.refund_status')
)
select phase,object_name,case when phase='004' then to_regclass('public.ev_vehicle_documents') is not null
else exists(select 1 from information_schema.columns where table_schema='public'
and table_name=split_part(object_name,'.',1) and column_name=split_part(object_name,'.',2)) end as present
from expected order by phase;
