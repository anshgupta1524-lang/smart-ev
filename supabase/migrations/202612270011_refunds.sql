-- Optional full refunds for Razorpay test orders only, after 010.
begin;
alter table public.invoices add column refund_status text check(refund_status in ('pending','refunded'));
alter table public.checkout_orders add column refund_actor uuid;
create function public.ev_refund(job uuid,actor uuid,provider_payment text,processed boolean)
returns void language plpgsql security definer set search_path='' as $$
declare o public.checkout_orders; i public.invoices;
begin
 if not exists(select 1 from public.profiles where id=actor and role='admin' and active) then raise exception 'Administrator required'; end if;
 select * into strict o from public.checkout_orders where booking_id=job and payment_id=provider_payment for update;
 select * into strict i from public.invoices where booking_id=job and paid and currency='INR' and amount*100=o.amount_paise for update;
 if i.refund_status='refunded' then return; end if;
 if processed then
   update public.payments set status='refunded' where booking_id=job and provider_reference=provider_payment and status='paid';
   if not found then raise exception 'No matching settlement'; end if;
   update public.invoices set refund_status='refunded' where booking_id=job;
   insert into public.audit_logs(actor_id,action,subject_id) values(actor,'test_refund_confirmed',job);
   insert into public.notifications(recipient_id,message) select owner_id,'Refund confirmed · INR '||i.amount from public.service_bookings where id=job;
 else
   if i.refund_status is not null then raise exception 'Already requested'; end if;
   update public.checkout_orders set refund_actor=actor where booking_id=job;
   update public.invoices set refund_status='pending' where booking_id=job;
   insert into public.audit_logs(actor_id,action,subject_id) values(actor,'test_refund_requested',job);
 end if;
end $$;
revoke all on function public.ev_refund(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.ev_refund(uuid,uuid,text,boolean) to service_role;
commit;
