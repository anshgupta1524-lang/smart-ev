-- Requires 007. Scope customer information and vehicle registration to active admins.
begin;
create or replace function public.ev_admin_directory()
returns table(id uuid,full_name text,phone text,role text,centre_id uuid,active boolean,created_at timestamptz,email text)
language plpgsql stable security definer set search_path='' as $$
begin
 perform ev_private.require_admin();
 return query select p.id,p.full_name,p.phone,p.role,p.centre_id,p.active,p.created_at,u.email::text
 from public.profiles p join auth.users u on u.id=p.id;
end $$;

create or replace function public.ev_register_vehicle(customer uuid,model text,plate text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform ev_private.require_admin();
 perform 1 from public.profiles where id=customer and role='owner' and active for update;
 if not found then raise exception 'Select an active customer'; end if;
 if nullif(trim(model),'') is null or nullif(trim(plate),'') is null then raise exception 'Model and registration required'; end if;
 insert into public.vehicles(owner_id,name,registration) values(customer,trim(model),upper(trim(plate))) returning id into result;
 insert into public.audit_logs(actor_id,action,subject_id) values(auth.uid(),'admin_vehicle_registered',result);
 return result;
end $$;
revoke all on function public.ev_admin_directory(), public.ev_register_vehicle(uuid,text,text) from public,anon;
grant execute on function public.ev_admin_directory(), public.ev_register_vehicle(uuid,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
