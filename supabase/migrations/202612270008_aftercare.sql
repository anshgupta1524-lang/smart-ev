-- Apply after 007. Notification delivery to external providers is opt-in.
begin;
alter table public.profiles add column avatar_path text check(
 avatar_path ~ '^[0-9a-f-]+/avatar_[0-9a-f-]+[.](png|jpg|webp)$' and split_part(avatar_path,'/',1)=id::text);
grant update(avatar_path) on public.profiles to authenticated;
alter table public.maintenance_schedules add column due_km integer check(due_km between 1 and 2147483647);
grant insert(due_km),update(due_km) on public.maintenance_schedules to authenticated;
alter table public.notifications add column schedule_id uuid references public.maintenance_schedules on delete cascade unique;
create table ev_private.email_queue(
 notification_id uuid primary key references public.notifications on delete cascade,
 status text not null default 'pending' check(status in ('pending','sent','failed','skipped')),
 attempts integer not null default 0 check(attempts>=0),queued_at timestamptz not null default now()
);
revoke all on ev_private.email_queue from public,anon,authenticated;

create function ev_private.aftercare() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid; content text;
begin
 if tg_table_name='notifications' then
  if exists(select 1 from public.profiles where id=new.recipient_id and active and email_alerts) then
   insert into ev_private.email_queue(notification_id) values(new.id);
  end if;
  return new;
 elsif tg_table_name='profiles' then
  if not new.email_alerts or not new.active then
   update ev_private.email_queue set status='skipped' where status='pending' and notification_id in
    (select id from public.notifications where recipient_id=new.id);
  end if;
  return new;
 elsif tg_table_name='service_bookings' then
  recipient:=new.owner_id;
  content:=new.service||' · '||new.status||' · '||to_char(new.appointment at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST';
 elsif tg_table_name='support_tickets' then
  recipient:=new.owner_id;
  content:='Support replied to ticket '||left(new.id::text,8);
 elsif tg_table_name='invoices' then
  select owner_id into recipient from public.service_bookings where id=new.booking_id;
  content:=(case when new.paid then 'Payment received' else 'Invoice issued' end)||' · GBP '||new.amount;
 elsif tg_table_name='maintenance_schedules' then
  delete from public.notifications where schedule_id=new.id;
  return new;
 end if;
 insert into public.notifications(recipient_id,message) values(recipient,content);
 return new;
end $$;
revoke all on function ev_private.aftercare() from public,anon,authenticated;
create trigger booking_event after insert or update of status,appointment on public.service_bookings for each row execute function ev_private.aftercare();
create trigger invoice_event after insert or update of paid on public.invoices for each row execute function ev_private.aftercare();
create trigger reply_event after update of reply on public.support_tickets for each row execute function ev_private.aftercare();
create trigger maintenance_event after update of title,due_date,due_km,completed_at on public.maintenance_schedules for each row execute function ev_private.aftercare();
create trigger queue_event after insert on public.notifications for each row execute function ev_private.aftercare();
create trigger email_opt_out after update of email_alerts,active on public.profiles for each row execute function ev_private.aftercare();

create function public.ev_reminders() returns void language sql security definer set search_path='' as $$
 insert into public.notifications(recipient_id,message,schedule_id)
 select m.owner_id,v.registration||' · '||m.title||' · due '||m.due_date||coalesce(' or '||m.due_km||' km',''),m.id
 from public.maintenance_schedules m join public.vehicles v on v.id=m.vehicle_id
 where m.owner_id=auth.uid() and ev_private.enabled() and m.completed_at is null
 and (m.due_date<=(now() at time zone 'Asia/Kolkata')::date+7 or m.due_km<=v.odometer_km)
 on conflict(schedule_id) do nothing
$$;
revoke all on function public.ev_reminders() from public,anon;
grant execute on function public.ev_reminders() to authenticated;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables)
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications')
 then alter publication supabase_realtime add table public.notifications; end if;
end $$;
commit;
