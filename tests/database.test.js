import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';

test('role isolation, slot conflicts, lifecycle and atomic billing',async t=>{
 const db=new PGlite();
 t.after(()=>db.close());
 const run=async sql=>(await db.query(sql)).rows;
 await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key default gen_random_uuid());
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
 grant usage on schema auth to authenticated;`);
 await db.exec(await readFile('supabase/migrations/202612270001_smartev.sql','utf8'));
 const [a,b,c,d,e]=(await run('insert into auth.users select gen_random_uuid() from generate_series(1,5) returning id')).map(x=>x.id);
 const [centre,other]=(await run('select id from service_centres')).map(x=>x.id);
 await db.exec(`update profiles set role='centre',centre_id='${centre}' where id='${c}';
 update profiles set role='centre',centre_id='${other}' where id='${d}';
 update profiles set role='admin' where id='${e}'; set role authenticated;`);
 const login=id=>run("set test.uid='"+id+"'");
 await login(a);
 const car=(await run("insert into vehicles(name,registration) values('EV','DEMO1') returning id"))[0].id;
 const book=`insert into service_bookings(vehicle_id,centre_id,appointment,service) values('${car}','${centre}',(current_date+2+time '10:00') at time zone 'Asia/Kolkata','Inspection') returning id`;
 const first=(await run(book))[0].id;
 await assert.rejects(run(book),/duplicate/);
 await run(`select ev_advance('${first}','Cancelled')`);
 const job=(await run(book))[0].id;
 const step=(status,charge=200)=>run(`select ev_advance('${job}','${status}','Sam',${charge},true)`);
 await assert.rejects(step('Confirmed'));
 await assert.rejects(run("update profiles set role='admin'"));
 for(const who of [b,d]){
  await login(who);
  await assert.rejects(run(book.replace("current_date+2","current_date+3")));
  assert.equal((await run('select * from service_bookings')).length,0);
  assert.equal((await run('select * from vehicles')).length,0);
  await assert.rejects(step('Confirmed'));
 }
 await login(c);
 await assert.rejects(step('Completed'));
 for(const s of ['Confirmed','In Progress','Quality Check','Ready for Pickup']) await step(s);
 await assert.rejects(step('Completed',-1));
 assert.equal((await run('select * from service_records')).length,0);
 await step('Completed');
 await assert.rejects(step('Completed'));
 for(const who of [a,e]){
  await login(who);
  assert.equal((await run('select * from invoices')).length,1);
  assert.equal((await run('select * from service_records')).length,1);
  await assert.rejects(run('delete from invoices'));
 }
 await login(b);
 assert.equal((await run('select * from invoices')).length,0);
});
