-- Optional college demo data. Run once in the Supabase SQL Editor.
begin;
lock table public.technicians in share row exclusive mode;
with centres as (
  select id, row_number() over(order by name,id)-1 as n
  from public.service_centres where active
), candidates as (
  select id, (array['Aarav Sharma','Priya Verma','Rohan Singh',
    'Neha Gupta','Aditya Patel','Kavya Nair',
    'Arjun Mehta','Sneha Rao','Karan Joshi',
    'Ishita Das','Vivek Kumar','Ananya Iyer'])[((n*3+i)%12+1)::int] as name
  from centres cross join generate_series(0,2) as i
)
insert into public.technicians(centre_id,name)
select c.id,c.name from candidates c
where not exists (
 select 1 from public.technicians t where t.centre_id=c.id
 and regexp_replace(lower(trim(t.name)), '^er[.]?[[:space:]]+', '')=lower(c.name)
)
returning centre_id,name,available;
commit;
