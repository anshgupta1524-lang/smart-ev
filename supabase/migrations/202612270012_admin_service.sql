-- Apply after 009. Checkout migrations 010 and 011 are optional.
begin;
set local lock_timeout='5s';
-- Keep existing grants, locks, billing validation and customer-only consent steps.
create or replace function ev_private.ev_progress(job uuid,target text,tech text default null,charge numeric default null,
 settled boolean default false,note text default null,eta timestamptz default null)
returns void language plpgsql security definer set search_path='' as $$
declare b public.service_bookings; p public.profiles;
begin
 select * into strict p from public.profiles where id=auth.uid() and active;
 select * into strict b from public.service_bookings where id=job and
 (p.role='admin' or (p.role='owner' and owner_id=p.id) or (p.role='centre' and centre_id=p.centre_id)) for update;
 if p.role='admin' then
  insert into public.audit_logs(actor_id,action,subject_id) values(p.id,'admin_service_status',job);
 end if;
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

create or replace function ev_private.ev_work(job uuid,target text,worker uuid default null,charge numeric default null,
 settled boolean default false,note text default null,eta timestamptz default null,parts jsonb default '[]')
returns void language plpgsql security definer set search_path='' as $$
declare b public.service_bookings; worker_name text; lines jsonb; subtotal numeric:=0; item record;
begin
 select * into strict b from public.service_bookings where id=job and exists(
 select 1 from public.profiles p where p.id=auth.uid() and p.active and
 (p.role='admin' or (p.role='centre' and p.centre_id=service_bookings.centre_id) or (p.role='owner' and p.id=service_bookings.owner_id))) for update;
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

create or replace function public.ev_work(job uuid,target text,worker uuid default null,charge numeric default null,
 settled boolean default false,note text default null,eta timestamptz default null,parts jsonb default '[]',
 rebate numeric default 0,tax numeric default 0) returns void language plpgsql security definer set search_path='' as $$
declare b public.service_bookings; adjustment numeric; remaining numeric; subtotal numeric;
begin
 select * into strict b from public.service_bookings where id=job and exists(
 select 1 from public.profiles p where p.id=auth.uid() and p.active and
 (p.role='admin' or (p.role='centre' and p.centre_id=service_bookings.centre_id) or (p.role='owner' and p.id=service_bookings.owner_id))) for update;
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

revoke all on function ev_private.ev_progress(uuid,text,text,numeric,boolean,text,timestamptz),
 ev_private.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb) from public,anon,authenticated;
revoke all on function public.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb,numeric,numeric) from public,anon;
grant execute on function public.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb,numeric,numeric) to authenticated;

create or replace function public.ev_admin_vehicles()
returns table(id uuid,owner_id uuid,name text,registration text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform ev_private.require_admin();
 return query select v.id,v.owner_id,v.name,v.registration,v.created_at from public.vehicles v;
end $$;
revoke all on function public.ev_admin_vehicles() from public,anon;
grant execute on function public.ev_admin_vehicles() to authenticated;
notify pgrst, 'reload schema';
commit;
