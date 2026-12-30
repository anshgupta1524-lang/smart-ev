-- Apply after 009. Enter fresh INR rates in Service Management after migration.
begin;
alter table public.service_centres alter column currency set default 'INR';
alter table public.service_bookings alter column currency set default 'INR';
alter table public.invoices alter column currency set default 'INR';
alter table public.payments alter column currency set default 'INR';
-- Keep old price lists for reference. Never reinterpret pound amounts as rupees.
create table if not exists ev_private.legacy_gbp_rates (
 centre_id uuid primary key, rates jsonb not null, archived_at timestamptz default now()
);
revoke all on ev_private.legacy_gbp_rates from public,anon,authenticated;
lock table public.service_centres in share row exclusive mode;
insert into ev_private.legacy_gbp_rates(centre_id,rates)
select id,rates from public.service_centres where currency='GBP'
on conflict do nothing;
update public.service_centres set currency='INR',rates='{}'::jsonb where currency='GBP';
-- Existing bookings retain their currency, including downstream invoices and payments.
commit;
