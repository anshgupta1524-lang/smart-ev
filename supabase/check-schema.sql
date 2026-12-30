-- Read-only migration indicators. These do not prove all policies or grants are present.
with expected(phase,object_name) as (values
 ('001','service_bookings.id'),('002','documents.vehicle_id'),
 ('003','profiles.active'),('004','ev_vehicle_documents'),('005','service_centres.capacity'),
 ('006','service_centres.rates'),('007','portal_settings.singleton'),
 ('008','profiles.avatar_path'),('009','service_bookings.currency'),
 ('010 optional','checkout_orders.order_id'),('011 optional','invoices.refund_status'),
 ('012','ev_admin_vehicles'),('014','ev_admin_directory'),('015','INR defaults')
)
select phase,object_name,case when phase='004' then to_regclass('public.ev_vehicle_documents') is not null
when phase='012' then to_regprocedure('public.ev_admin_vehicles()') is not null
when phase='014' then to_regprocedure('public.ev_admin_directory()') is not null
 and to_regprocedure('public.ev_register_vehicle(uuid,text,text)') is not null
when phase='015' then (select count(*)=4 from information_schema.columns where table_schema='public'
 and table_name in ('service_centres','service_bookings','payments','invoices')
 and column_name='currency' and column_default like '%INR%')
 and not exists(select 1 from public.service_centres c where to_jsonb(c)->>'currency' is distinct from 'INR')
else exists(select 1 from information_schema.columns where table_schema='public'
and table_name=split_part(object_name,'.',1) and column_name=split_part(object_name,'.',2)) end as present
from expected order by phase;
