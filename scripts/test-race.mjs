// Disposable Windows PostgreSQL instance. No connection to the hosted project.
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,readdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import pg from '../node_modules/smartev-db-check/node_modules/pg/lib/index.js';
const bin=resolve('node_modules/smartev-db-check/node_modules/@embedded-postgres/windows-x64/native/bin');
const dir=mkdtempSync(join(tmpdir(),'smartev-race-'));
const data=join(dir,'db'),pw=join(dir,'pw'),password=randomUUID();
const port=52000+Math.floor(Math.random()*9000);
const cmd=(name,...args)=>execFileSync(join(bin,name+'.exe'),args,{windowsHide:true,stdio:'ignore',timeout:30000});
const clients=[];
let started=false;
async function connect(){
 const c=new pg.Client({host:'127.0.0.1',port,user:'postgres',password,database:'postgres',statement_timeout:8000});
 await c.connect();clients.push(c);return c;
}
try{
 writeFileSync(pw,password);
 cmd('initdb','-D',data,'-U','postgres','-A','scram-sha-256','--pwfile='+pw,'--locale=C','-E','UTF8');
 cmd('pg_ctl','-D',data,'-l',join(dir,'pg.log'),'-o','-h 127.0.0.1 -p '+port,'-w','start');started=true;
 const db=await connect();
 await db.query(`create role anon; create role authenticated; create role service_role;
 create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(),email text,raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
 grant usage on schema auth to authenticated;
 create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text); alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated; grant all on storage.objects to authenticated,anon;`);
 for(const f of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort()){
  if(process.argv.includes('--upgrade') && /^20261227000[3-9]_/.test(f)){
   if(!f.startsWith('202612270003'))continue;
   const user=(await db.query('insert into auth.users default values returning id')).rows[0].id;
   await db.query("insert into vehicles(owner_id,name,registration) values($1,'Existing EV','OLD001')",[user]);
   const upgrade=readFileSync('supabase/upgrade-003-009.sql','utf8');
   const result=await db.query(upgrade);
   assert.deepEqual(result.at(-1).rows.filter(r=>!r.present).map(r=>r.phase),['010 optional','011 optional']);
   assert.equal((await db.query("select * from vehicles where owner_id=$1 and registration='OLD001'",[user])).rowCount,1);
   await assert.rejects(db.query(upgrade),/Upgrade already started/);
   await db.query('rollback');
   console.log('PASS core upgrade 003-009, existing vehicle retained, repeat run rejected');
   continue;
  }
  await db.query(readFileSync(join('supabase/migrations',f),'utf8'));
 }
 const sample=readFileSync('supabase/sample-technicians.sql','utf8');
 await db.query(sample);
 await db.query(sample);
 const roster=await db.query('select count(t.id)::int as total from service_centres c left join technicians t on t.centre_id=c.id where c.active group by c.id');
 assert(roster.rows.length>0 && roster.rows.every(r=>r.total===3));
 console.log('PASS sample technicians',roster.rows.length*3,'after two runs');
 const indicators=await db.query(readFileSync('supabase/check-schema.sql','utf8'));
 assert.deepEqual(indicators.rows.filter(row=>!row.present),[]);
 const centre=(await db.query('select id from service_centres limit 1')).rows[0].id;
 const owners=await Promise.all([1,2].map(async i=>{
  const id=(await db.query('insert into auth.users default values returning id')).rows[0].id;
  const c=await connect();
  await c.query("set role authenticated; set test.uid='"+id+"'");
  const car=(await c.query("insert into vehicles(name,registration) values('Test EV',$1) returning id",['TEST0'+i])).rows[0].id;
  return {c,car};
 }));
 const book=({c,car})=>c.query("insert into service_bookings(vehicle_id,centre_id,appointment,service) values($1,$2,(current_date+3+time '11:00') at time zone 'Asia/Kolkata','Battery Inspection') returning id",[car,centre]);
 await owners[0].c.query('begin');
 await book(owners[0]);
 const other=book(owners[1]).then(()=>null,e=>e);
 let blocked=false;
 for(let i=0;i<50;i++){
  blocked=(await db.query('select cardinality(pg_blocking_pids($1))>0 as blocked',[owners[1].c.processID])).rows[0].blocked;
  if(blocked)break;
  await new Promise(r=>setTimeout(r,20));
 }
 await owners[0].c.query('commit');
 const error=await other;
 assert(blocked);
 assert.match(error?.message||'',/Slot taken/);
 assert.equal((await db.query('select count(*) from service_bookings')).rows[0].count,'1');
 assert.equal((await db.query('select currency from service_bookings')).rows[0].currency,'INR');
 assert.equal((await owners[1].c.query('select * from service_bookings')).rowCount,0);
 console.log('PASS 15 migrations, overlapping PostgreSQL transactions, one booking, second owner denied');
}finally{
 await Promise.allSettled(clients.map(c=>c.end()));
 if(started)cmd('pg_ctl','-D',data,'-m','fast','-w','stop');
 if(!existsSync(join(data,'postmaster.pid')))rmSync(dir,{recursive:true,force:true,maxRetries:5});
}
