begin;
create table public.service_centres (
 id uuid primary key default gen_random_uuid(), name text unique not null
);
insert into public.service_centres(name) values ('SmartEV Central'), ('SmartEV North');
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 role text not null default 'owner' check(role in ('owner','centre','admin')),
 centre_id uuid references public.service_centres,
 check ((role='centre') = (centre_id is not null))
);
create function public.ev_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id) values(new.id) on conflict do nothing;
 return new;
end $$;
revoke all on function public.ev_profile() from public,anon,authenticated;
create trigger ev_signup after insert on auth.users for each row execute function public.ev_profile();
insert into public.profiles(id) select id from auth.users on conflict do nothing;

create table public.vehicles (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references public.profiles,
 name text not null check(length(trim(name)) between 1 and 80),
 registration text not null check(length(trim(registration)) between 1 and 24),
 unique(id,owner_id)
);
create unique index ev_plate on public.vehicles(upper(replace(registration,' ','')));
create table public.service_bookings (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references public.profiles,
 vehicle_id uuid not null, foreign key(vehicle_id,owner_id) references public.vehicles(id,owner_id),
 centre_id uuid not null references public.service_centres,
 appointment timestamptz not null, service text not null check(length(trim(service)) between 1 and 100),
 status text not null default 'Pending Approval', technician text,
 created_at timestamptz not null default now()
);
create unique index ev_slot on public.service_bookings(centre_id,appointment) where status not in ('Rejected','Cancelled');
create index ev_owner on public.service_bookings(owner_id);
create table public.service_stage_updates (
 id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.service_bookings,
 status text not null, created_at timestamptz not null default clock_timestamp()
);
create index ev_timeline on public.service_stage_updates(booking_id);
create table public.service_records (
 booking_id uuid primary key references public.service_bookings, completed_at timestamptz not null default now()
);
create table public.invoices (
 booking_id uuid primary key references public.service_records,
 amount numeric(10,2) not null check(amount>0 and amount<100000000), paid boolean not null default false
);
do $$ declare t text;
begin
 foreach t in array array['profiles','vehicles','service_centres','service_bookings','service_stage_updates','service_records','invoices'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 end loop;
end $$;
create policy self on public.profiles for select to authenticated using(id=auth.uid());
create policy centres on public.service_centres for select to authenticated using(true);
create policy jobs on public.service_bookings for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=auth.uid() and
 (p.role='admin' or p.centre_id=service_bookings.centre_id or (p.role='owner' and owner_id=p.id)))
);
create policy cars on public.vehicles for select to authenticated using (
 owner_id=auth.uid() or exists(select 1 from public.service_bookings b where b.vehicle_id=vehicles.id)
);
create policy stages on public.service_stage_updates for select to authenticated using (exists(select 1 from public.service_bookings b where b.id=booking_id));
create policy history on public.service_records for select to authenticated using (exists(select 1 from public.service_bookings b where b.id=booking_id));
create policy bills on public.invoices for select to authenticated using (exists(select 1 from public.service_bookings b where b.id=booking_id));
grant insert(name,registration) on public.vehicles to authenticated;
create policy add_car on public.vehicles for insert to authenticated with check (
 owner_id=auth.uid() and exists(select 1 from public.profiles where id=auth.uid() and role='owner')
);
grant insert(vehicle_id,centre_id,appointment,service) on public.service_bookings to authenticated;
create policy reserve on public.service_bookings for insert to authenticated with check (
 owner_id=auth.uid() and exists(select 1 from public.profiles where id=auth.uid() and role='owner')

 and appointment>now() and extract(minute from appointment at time zone 'Asia/Kolkata')=0
 and extract(second from appointment)=0 and extract(hour from appointment at time zone 'Asia/Kolkata') between 9 and 17
);

create function public.ev_advance(job uuid, target text, tech text default null, charge numeric default null, settled boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare b public.service_bookings; p public.profiles;
begin
 select * into strict p from public.profiles where id=auth.uid();
 select * into strict b from public.service_bookings where id=job and
 ((p.role='owner' and owner_id=p.id) or (p.role='centre' and centre_id=p.centre_id)) for update;
 if p.role='owner' then
   if target is distinct from 'Cancelled' or b.status not in ('Pending Approval','Confirmed') then raise exception 'Cannot cancel this job'; end if;
 elsif not (
   (b.status='Pending Approval' and target in ('Confirmed','Rejected')) or
   (b.status='Confirmed' and target='In Progress') or
   (b.status='In Progress' and target='Quality Check') or
   (b.status='Quality Check' and target='Ready for Pickup') or
   (b.status='Ready for Pickup' and target='Completed')
 ) then raise exception 'Invalid stage'; end if;
 if target='In Progress' and nullif(trim(tech),'') is null then raise exception 'Technician required'; end if;
 update public.service_bookings set status=target, technician=case when target='In Progress' then trim(tech) else technician end where id=job;
 insert into public.service_stage_updates(booking_id,status) values(job,target);
 if target='Completed' then
   insert into public.service_records(booking_id) values(job);
   insert into public.invoices(booking_id,amount,paid) values(job,charge,settled);
 end if;
end $$;
revoke all on function public.ev_advance(uuid,text,text,numeric,boolean) from public,anon;
grant execute on function public.ev_advance(uuid,text,text,numeric,boolean) to authenticated;
commit;
