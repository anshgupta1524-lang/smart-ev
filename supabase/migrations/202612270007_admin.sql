-- Apply once after 006. Do not infer creation dates for pre-existing records.
begin;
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
commit;
