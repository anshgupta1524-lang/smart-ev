-- Optional owner-entered diagnostics. Existing owner-only vehicle UPDATE policies apply.
begin;
alter table public.vehicles
 add column charge_pct integer check(charge_pct between 0 and 100),
 add column range_km integer check(range_km between 0 and 3000),
 add column temperature_c numeric check(temperature_c between -100 and 200),
 add column front_left numeric check(front_left between 0 and 150),
 add column front_right numeric check(front_right between 0 and 150),
 add column rear_left numeric check(rear_left between 0 and 150),
 add column rear_right numeric check(rear_right between 0 and 150),
 add column wh_km numeric check(wh_km between 0 and 5000),
 add column saved_kg numeric check(saved_kg between 0 and 10000000),
 add column eco_score integer check(eco_score between 0 and 100),
 add column target_front numeric check(target_front between 1 and 150),
 add column target_rear numeric check(target_rear between 1 and 150),
 add column reading_at timestamptz;
grant update(charge_pct,range_km,temperature_c,front_left,front_right,rear_left,rear_right,wh_km,saved_kg,eco_score,target_front,target_rear,reading_at)
 on public.vehicles to authenticated;
notify pgrst, 'reload schema';
commit;
