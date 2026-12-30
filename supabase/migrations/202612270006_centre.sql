-- Apply after 005. Keep the existing booking workflow as the transition authority.
begin;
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
commit;
