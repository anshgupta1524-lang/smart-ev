-- Apply once after 002. Existing profiles stay active.
begin;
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
commit;
