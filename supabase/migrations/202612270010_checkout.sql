-- Optional test-mode checkout. Apply after 009.
begin;
create table public.checkout_orders(
 booking_id uuid primary key references public.invoices,
 order_id text unique not null,amount_paise bigint not null check(amount_paise>0),
 payment_id text unique,created_at timestamptz default now() not null
);
alter table public.checkout_orders enable row level security;
revoke all on public.checkout_orders from public,anon,authenticated;
grant select,insert on public.checkout_orders to service_role;

create function ev_private.guard_settlement() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='checkout_orders' then
  perform 1 from public.invoices where booking_id=new.booking_id and not paid and currency='INR'
    and amount*100=new.amount_paise for update;
  if not found then raise exception 'Invoice not available'; end if;
 elsif new.paid and exists(select 1 from public.checkout_orders where booking_id=new.booking_id and payment_id is null) then
  raise exception 'Online checkout already started. Reconcile before manual settlement.';
 end if;
 return new;
end $$;
revoke all on function ev_private.guard_settlement() from public,anon,authenticated;
create trigger ev_order_guard before insert on public.checkout_orders for each row execute function ev_private.guard_settlement();
create trigger ev_invoice_guard before update of paid on public.invoices for each row execute function ev_private.guard_settlement();

create function public.ev_capture(provider_order text,provider_payment text,paise bigint)
returns void language plpgsql security definer set search_path='' as $$
declare o public.checkout_orders;
begin
 select * into strict o from public.checkout_orders where order_id=provider_order for update;
 if paise is distinct from o.amount_paise or nullif(provider_payment,'') is null then raise exception 'Payment mismatch'; end if;
 if o.payment_id=provider_payment then return; end if;
 if o.payment_id is not null then raise exception 'Order already settled'; end if;
 update public.checkout_orders set payment_id=provider_payment where booking_id=o.booking_id;
 update public.invoices set paid=true where booking_id=o.booking_id and not paid and currency='INR' and amount*100=paise;
 if not found then raise exception 'Invoice mismatch'; end if;
 insert into public.payments(booking_id,provider_reference,amount,status) values(o.booking_id,provider_payment,paise/100.0,'paid');
end $$;
revoke all on function public.ev_capture(text,text,bigint) from public,anon,authenticated;
grant execute on function public.ev_capture(text,text,bigint) to service_role;
commit;
