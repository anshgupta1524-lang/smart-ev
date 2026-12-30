import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
const dir='supabase/migrations/';
const files=readdirSync(dir).filter(f=>/^20261227000[3-9]_.*\.sql$/.test(f)).sort();
if(files.length!==7)throw Error('Expected seven migrations');
const body=files.map((f,i)=>{
 const sql=readFileSync(dir+f,'utf8').replaceAll('\r','');
 if(!f.startsWith('20261227000'+(i+3))||!/^begin;$/m.test(sql)||!/^commit;$/m.test(sql))throw Error(f);
 return '-- '+f+'\n'+sql.replace(/^begin;$/m,'').replace(/^commit;$/m,'');
}).join('\n');
const check=readFileSync('supabase/check-schema.sql','utf8');
writeFileSync('supabase/upgrade-003-009.sql',`-- SmartEV core upgrade. Run once in SQL Editor after 001 and 002.
-- Back up the database first. Do not run the individual 003-009 scripts afterwards.
begin;
set local lock_timeout='5s';
do $guard$
begin
 if to_regclass('public.documents') is null or to_regprocedure('public.ev_write_limit()') is null
 or not exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='email_alerts') then
   raise exception 'Missing foundation objects. Verify migrations 001 and 002.';
 end if;
 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='active')
 or to_regclass('public.portal_settings') is not null then
   raise exception 'Upgrade already started or applied. Check schema before proceeding.';
 end if;
end $guard$;
${body}
notify pgrst, 'reload schema';
commit;
${check}`);

