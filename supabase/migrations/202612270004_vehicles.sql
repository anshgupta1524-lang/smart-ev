-- Apply once after migration 003.
begin;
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
commit;
