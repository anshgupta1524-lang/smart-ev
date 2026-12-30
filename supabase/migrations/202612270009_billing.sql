-- Apply after 008. No historic conversion. Each booking snapshots its centre currency.
begin;
alter table public.service_centres add column currency text not null default 'GBP' check(currency in ('GBP','INR'));
alter table public.service_bookings add column currency text not null default 'GBP' check(currency in ('GBP','INR')),
 add column discount numeric(10,2) not null default 0 check(discount between 0 and 99999999),
 add column tax_rate numeric(5,2) not null default 0 check(tax_rate between 0 and 100);
alter table public.invoices add column invoice_no bigint generated always as identity unique,
 add column currency text not null default 'GBP', add column discount numeric(10,2) not null default 0,
 add column tax_amount numeric(10,2) not null default 0, add column tax_rate numeric(5,2) not null default 0;
alter table public.payments add column currency text not null default 'GBP';
create function ev_private.ev_currency() returns trigger language plpgsql security definer set search_path='' as $$
declare b public.service_bookings;
begin
 if tg_table_name='service_bookings' then
  select c.currency into new.currency from public.service_centres c where id=new.centre_id;
 elsif tg_table_name='service_stage_updates' then
  if new.status='Awaiting approval' then
    new.remarks:=regexp_replace(new.remarks,'^GBP ',(select currency||' ' from public.service_bookings where id=new.booking_id));
  end if;
 else
  select * into strict b from public.service_bookings where id=new.booking_id;
  new.currency:=b.currency;
  if tg_table_name='invoices' then
   new.discount:=b.discount;
   new.tax_rate:=b.tax_rate;
   new.tax_amount:=round(new.amount*b.tax_rate/(100+b.tax_rate),2);
  end if;
 end if;
 return new;
end $$;
revoke all on function ev_private.ev_currency() from public,anon,authenticated;
create trigger ev_currency before insert on public.service_bookings for each row execute function ev_private.ev_currency();
create trigger ev_currency before insert on public.service_stage_updates for each row execute function ev_private.ev_currency();
create trigger ev_currency before insert on public.invoices for each row execute function ev_private.ev_currency();
create trigger ev_currency before insert on public.payments for each row execute function ev_private.ev_currency();

-- Preserve the approved total. GST is included in the quote, not added again.
alter function public.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb) set schema ev_private;
revoke all on function ev_private.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb) from public,anon,authenticated;
create function public.ev_work(job uuid,target text,worker uuid default null,charge numeric default null,
 settled boolean default false,note text default null,eta timestamptz default null,parts jsonb default '[]',
 rebate numeric default 0,tax numeric default 0) returns void language plpgsql security definer set search_path='' as $$
declare b public.service_bookings; adjustment numeric; remaining numeric; subtotal numeric;
begin
 select * into strict b from public.service_bookings where id=job and exists(
 select 1 from public.profiles p where p.id=auth.uid() and p.active and
 ((p.role='centre' and p.centre_id=service_bookings.centre_id) or (p.role='owner' and p.id=service_bookings.owner_id))) for update;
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
revoke all on function public.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb,numeric,numeric) from public,anon;
grant execute on function public.ev_work(uuid,text,uuid,numeric,boolean,text,timestamptz,jsonb,numeric,numeric) to authenticated;

-- Format invoice alerts with the currency on the saved invoice.
create function ev_private.billing_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.notifications(recipient_id,message)
 select owner_id,(case when new.paid then 'Payment received' else 'Invoice issued' end)||' · '||new.currency||' '||new.amount
 from public.service_bookings where id=new.booking_id;
 return new;
end $$;
revoke all on function ev_private.billing_notice() from public,anon,authenticated;
drop trigger invoice_event on public.invoices;
create trigger invoice_event after insert or update of paid on public.invoices for each row execute function ev_private.billing_notice();

create function public.ev_indian_centre(title text,street text,mobile text,enabled boolean,opening integer,closing integer,bays integer,prices jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 result:=public.ev_admin_centre(null,title,street,mobile,enabled,opening,closing,bays,prices);
 update public.service_centres set currency='INR' where id=result;
 return result;
end $$;
revoke all on function public.ev_indian_centre(text,text,text,boolean,integer,integer,integer,jsonb) from public,anon;
grant execute on function public.ev_indian_centre(text,text,text,boolean,integer,integer,integer,jsonb) to authenticated;
commit;
