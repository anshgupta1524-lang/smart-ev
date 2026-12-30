-- Run once after 202612270001_smartev.sql. All changes roll back together.
begin;
alter table public.profiles
 add column full_name text check(length(full_name) between 1 and 100),
 add column phone text check(phone ~ '^[+]?[0-9]{7,15}$'),
 add column address text check(length(address)<=500),
 add column theme text not null default 'system' check(theme in ('light','dark','system')),
 add column email_alerts boolean not null default true;
alter table public.vehicles
 add column vin text check(vin ~ '^[A-HJ-NPR-Z0-9]{17}$') unique,
 add column model_year integer check(model_year between 1900 and 2100),
 add column purchase_date date, add column warranty_until date,
 add column battery_warranty_until date, add column insurance_until date,
 add column odometer_km integer check(odometer_km>=0),
 add column battery_kwh numeric(7,2) check(battery_kwh between 0.01 and 5000),
 add column battery_health integer check(battery_health between 0 and 100),
 add check(warranty_until>=purchase_date);
alter table public.profiles add column default_vehicle_id uuid,
 add foreign key(default_vehicle_id,id) references public.vehicles(id,owner_id);
alter table public.service_centres
 add column address text check(length(address)<=500),
 add column phone text check(phone ~ '^[+]?[0-9]{7,15}$'),
 add column active boolean not null default true;
alter table public.service_bookings
 add column issue text check(length(issue)<=2000),
 add column estimated_completion timestamptz,
 add column estimate numeric(10,2) check(estimate between 0 and 99999999),
 add unique(id,centre_id), add unique(id,owner_id);
create index ev_car_owner on public.vehicles(owner_id);
create index ev_car_jobs on public.service_bookings(vehicle_id);
create index ev_centre_queue on public.service_bookings(centre_id,status,appointment);
create index ev_staff on public.profiles(centre_id);

create table public.technicians(
 id uuid primary key default gen_random_uuid(),
 centre_id uuid not null references public.service_centres,
 name text not null check(length(trim(name)) between 1 and 100),
 available boolean not null default true, unique(id,centre_id)
);
alter table public.service_bookings add column technician_id uuid,
 add foreign key(technician_id,centre_id) references public.technicians(id,centre_id);
create table public.service_types(
 id uuid primary key default gen_random_uuid(),
 name text not null unique check(length(trim(name)) between 1 and 100),
 active boolean not null default true
);
insert into public.service_types(name) values ('General Maintenance'),('Battery Inspection'),('Motor Inspection'),
 ('Brake Servicing'),('Tyre Inspection'),('Electrical System Diagnosis'),('Software Inspection'),('Other Repair');
create table public.service_slots(
 centre_id uuid references public.service_centres,
 appointment timestamptz, available boolean not null default true,
 primary key(centre_id,appointment)
);
create table public.inspection_reports(
 booking_id uuid primary key, centre_id uuid not null,
 foreign key(booking_id,centre_id) references public.service_bookings(id,centre_id),
 findings text not null check(length(trim(findings)) between 1 and 4000),
 created_at timestamptz not null default now()
);
create table public.invoice_items(
 id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.invoices,
 description text not null check(length(trim(description)) between 1 and 200),
 quantity integer not null check(quantity between 1 and 100000),
 unit_price numeric(10,2) not null check(unit_price between 0 and 99999999)
);
create table public.payments(
 id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.invoices,
 provider_reference text not null unique check(length(trim(provider_reference))>0),
 amount numeric(10,2) not null check(amount between 0.01 and 99999999),
 status text not null check(status in ('pending','paid','failed','refunded')),
 created_at timestamptz not null default now()
);
create table public.maintenance_schedules(
 id uuid primary key default gen_random_uuid(), vehicle_id uuid not null,
 owner_id uuid not null default auth.uid(), foreign key(vehicle_id,owner_id) references public.vehicles(id,owner_id),
 title text not null check(length(trim(title)) between 1 and 120),due_date date not null,completed_at timestamptz
);
create table public.notifications(
 id uuid primary key default gen_random_uuid(), recipient_id uuid not null references public.profiles,
 message text not null check(length(trim(message)) between 1 and 1000),is_read boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.support_tickets(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null default auth.uid() references public.profiles,
 message text not null check(length(trim(message)) between 1 and 3000),
 status text not null default 'open' check(status in ('open','resolved')),
 reply text check(length(reply)<=3000),created_at timestamptz not null default now()
);
create table public.reviews(
 booking_id uuid primary key references public.service_records,
 owner_id uuid not null default auth.uid(),foreign key(booking_id,owner_id) references public.service_bookings(id,owner_id),
 rating smallint not null check(rating between 1 and 5), feedback text check(length(feedback)<=1000)
);
create table public.documents(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references public.profiles,
 vehicle_id uuid, foreign key(vehicle_id,owner_id) references public.vehicles(id,owner_id),
 object_path text not null unique check(split_part(object_path,'/',1)=owner_id::text and object_path ~ '^[0-9a-f-]+/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp|pdf)$')
);
create table public.audit_logs(
 id uuid primary key default gen_random_uuid(), actor_id uuid not null,
 action text not null, subject_id uuid not null,created_at timestamptz not null default now()
);
create index ev_technicians on public.technicians(centre_id);
create index ev_items on public.invoice_items(booking_id);
create index ev_payments on public.payments(booking_id);
create index ev_due on public.maintenance_schedules(owner_id,due_date);
create index ev_inbox on public.notifications(recipient_id,created_at desc);
create index ev_tickets on public.support_tickets(owner_id,created_at desc);
create index ev_documents on public.documents(owner_id);
create index ev_audit on public.audit_logs(actor_id,created_at desc);

do $$ declare t text;
begin
 foreach t in array array['technicians','service_types','service_slots','inspection_reports','invoice_items','payments',
 'maintenance_schedules','notifications','support_tickets','reviews','documents','audit_logs'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 end loop;
 foreach t in array array['inspection_reports','invoice_items','payments','reviews'] loop
 execute format('create policy related_job on public.%I for select to authenticated using (exists(select 1 from public.service_bookings b where b.id=booking_id))',t);
 end loop;
end $$;

grant update(full_name,phone,address,theme,email_alerts,default_vehicle_id) on public.profiles to authenticated;
create policy edit_profile on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
-- Centre staff need only the vehicle summary used by the queue.
revoke select on public.vehicles from authenticated;
grant select(id,owner_id,name,registration) on public.vehicles to authenticated;
create function public.ev_my_vehicles() returns setof public.vehicles
language sql stable security definer set search_path='' as $$
 select v.* from public.vehicles v where v.owner_id=auth.uid()
$$;
revoke all on function public.ev_my_vehicles() from public,anon;
grant execute on function public.ev_my_vehicles() to authenticated;
grant update(name,registration,vin,model_year,purchase_date,warranty_until,battery_warranty_until,insurance_until,odometer_km,battery_kwh,battery_health) on public.vehicles to authenticated;
create policy edit_vehicle on public.vehicles for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
grant insert(issue) on public.service_bookings to authenticated;
create policy active_centre on public.service_bookings as restrictive for insert to authenticated with check(
 exists(select 1 from public.service_centres c where c.id=service_bookings.centre_id and c.active)
 and not exists(select 1 from public.service_slots s where s.centre_id=service_bookings.centre_id and s.appointment=service_bookings.appointment and not s.available)
);
create policy catalogue on public.service_types for select to authenticated using(active);
create policy timetable on public.service_slots for select to authenticated using(true);
create policy staff on public.technicians for select to authenticated using(
 exists(select 1 from public.profiles p where p.id=auth.uid() and (p.role='admin' or p.centre_id=technicians.centre_id))
);
grant insert(centre_id,name),update(name,available) on public.technicians to authenticated;
create policy manage_team on public.technicians for all to authenticated using(
 centre_id=(select centre_id from public.profiles where id=auth.uid())
);
grant insert(booking_id,centre_id,findings) on public.inspection_reports to authenticated;
create policy inspect on public.inspection_reports for insert to authenticated with check(
 centre_id=(select centre_id from public.profiles where id=auth.uid())
);
grant insert(vehicle_id,title,due_date),update(title,due_date,completed_at) on public.maintenance_schedules to authenticated;
create policy own_schedule on public.maintenance_schedules for all to authenticated using(owner_id=auth.uid());
grant update(is_read) on public.notifications to authenticated;
create policy inbox on public.notifications for all to authenticated using(recipient_id=auth.uid());
grant insert(message) on public.support_tickets to authenticated;
create policy raise_ticket on public.support_tickets for insert to authenticated with check(owner_id=auth.uid());
create policy see_ticket on public.support_tickets for select to authenticated using(
 owner_id=auth.uid() or exists(select 1 from public.profiles where id=auth.uid() and role='admin')
);
grant insert(booking_id,rating,feedback) on public.reviews to authenticated;
create policy review on public.reviews for insert to authenticated with check(owner_id=auth.uid());
grant insert(vehicle_id,object_path),delete on public.documents to authenticated;
create policy own_documents on public.documents for all to authenticated using(owner_id=auth.uid());
create policy audit_admin on public.audit_logs for select to authenticated using(
 exists(select 1 from public.profiles where id=auth.uid() and role='admin')
);

-- Only this narrow administrative operation is exposed to authenticated users.
create function public.ev_reply(ticket uuid,answer text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and role='admin') then raise exception 'Admin required'; end if;
 if nullif(trim(answer),'') is null then raise exception 'Reply required'; end if;
 update public.support_tickets set reply=trim(answer),status='resolved' where id=ticket and status='open';
 if not found then raise exception 'Ticket unavailable'; end if;
 insert into public.audit_logs(actor_id,action,subject_id) values(auth.uid(),'resolve_ticket',ticket);
end $$;
revoke all on function public.ev_reply(uuid,text) from public,anon;
grant execute on function public.ev_reply(uuid,text) to authenticated;

-- Limit successful booking and ticket creation per account within a rolling minute.
create function public.ev_write_limit() returns trigger language plpgsql security definer set search_path='' as $$
declare recent int;
begin
 perform pg_advisory_xact_lock(hashtext(tg_table_name),hashtext(new.owner_id::text));
 execute format('select count(*) from public.%I where owner_id=$1 and created_at>now()-interval ''1 minute''',tg_table_name)
 into recent using new.owner_id;
 if recent>=10 then raise exception 'Please wait before submitting again'; end if;
 return new;
end $$;
revoke all on function public.ev_write_limit() from public,anon,authenticated;
create trigger limit_jobs before insert on public.service_bookings for each row execute function public.ev_write_limit();
create trigger limit_tickets before insert on public.support_tickets for each row execute function public.ev_write_limit();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('smartev-private','smartev-private',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf']);
-- Existing broad policies on other buckets must not expose this bucket.
create policy ev_bucket_boundary on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id <> 'smartev-private' or (auth.uid() is not null and split_part(name,'/',1)=auth.uid()::text))
 with check(bucket_id <> 'smartev-private' or (split_part(name,'/',1)=auth.uid()::text
 and name ~ '^[0-9a-f-]+/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp|pdf)$'));
create policy ev_private_files on storage.objects for all to authenticated
 using(bucket_id='smartev-private' and split_part(name,'/',1)=auth.uid()::text)
 with check(bucket_id='smartev-private' and split_part(name,'/',1)=auth.uid()::text
 and name ~ '^[0-9a-f-]+/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp|pdf)$');
commit;
