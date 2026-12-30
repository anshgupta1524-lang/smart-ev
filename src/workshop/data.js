import {readPages} from './pagination';
import {includedTax} from './billing';
import { createClient } from '@supabase/supabase-js';

const env = import.meta.env;
export const demo = import.meta.env.DEV && import.meta.env.MODE === 'fixtures' && import.meta.env.VITE_BROWSER_SUITE === 'true';
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const url = env.VITE_SUPABASE_URL?.trim();
const authFragment = new URLSearchParams(globalThis.location?.hash?.slice(1));
export const inviteToken = authFragment.get('type')==='invite' ? authFragment.get('access_token') : null;
export const client = !demo && url?.startsWith('https://') && key ? createClient(url,key) : null;
export const incomplete = !demo && !client;
export const stages = ['Pending Approval','Confirmed','Vehicle received','Inspection','Awaiting approval','Repair approved','In Progress','Quality Check','Ready for Pickup','Delivered','Completed'];
const storageKey = 'smartev.workshop.v1';
const tables=['service_centres','vehicles','service_bookings','service_stage_updates','invoices','service_records'];
const seed = () => ({
  service_centres: [{id:'central',name:'SmartEV Central',currency:'INR',address:'Pune, Maharashtra'},{id:'north',name:'SmartEV North',currency:'INR',address:'New Delhi, India'}],
  vehicles: [{id:'car',name:'Tata Nexon EV',registration:'DL01AB1234'}],
  service_bookings: [], service_stage_updates: [], invoices: [], service_records: []
});
function local() {
  const db=JSON.parse(localStorage.getItem(storageKey)) ?? seed();
  db.settings??={booking_open:true,announcement:''};
  db.directory??=[
    {id:'admin',full_name:'Demo admin',role:'admin',active:true},
    {id:'owner',full_name:'Demo owner',role:'owner',active:true},
    {id:'manager',full_name:'Central manager',role:'centre',centre_id:'central',active:true}
  ];
  db.audit_logs??=[];
  db.support_tickets??=[{id:'example',owner_id:'owner',message:'Please confirm my appointment time.',status:'open'}];
  db.payments??=[];
  db.notifications??=[];
  db.maintenance_schedules??=[];
  return db;
}
export function reset() { localStorage.removeItem(storageKey); }

async function check(query) {
  const {data,error} = await query;
  if(error?.code==='23505' && error.message.includes('ev_busy_technician'))throw Error('Technician already assigned. Refresh and select another.');
  if(error) throw new Error(error.code==='23505' ? 'This registration, VIN or slot is already taken.' : error.message);
  return data;
}
export async function load(role,centre) {
  if (incomplete) throw Error("Supabase configuration required.");
  if (demo) {
    const data = local();
    data.technicians??=[];
    data.inspection_reports??=[];
    data.invoice_items??=[];
    data.reviews??=[];
    data.contacts=[];
    if (role==='centre') {
      data.centre_id=centre;
      data.technicians=data.technicians.filter(t=>t.centre_id===centre);
      data.service_bookings=data.service_bookings.filter(b=>b.centre_id===centre);
      const ids=new Set(data.service_bookings.map(b=>b.id));
      data.contacts=data.service_bookings.filter(b=>!['Rejected','Cancelled','Completed'].includes(b.status)).map(b=>({booking_id:b.id,customer:'Demo owner'}));
      for(const name of ['service_stage_updates','service_records','invoices','payments','inspection_reports','invoice_items','reviews']){
        data[name]=data[name].filter(row=>ids.has(row.booking_id));
      }
      data.vehicles=data.vehicles.filter(v=>data.service_bookings.some(b=>b.vehicle_id===v.id));
    }
    if(role==='owner'){
      const today=new Date(Date.now()+7*86400000+19800000).toISOString().slice(0,10);
      for(const m of data.maintenance_schedules){
        const v=data.vehicles.find(x=>x.id===m.vehicle_id);
        if(v && !m.completed_at && (m.due_date<=today || m.due_km && v?.odometer_km>=m.due_km) && !data.notifications.some(n=>n.schedule_id===m.id)){
          notifyOwner(data,v.registration+' - '+m.title+' due',m.id);
          localStorage.setItem(storageKey,JSON.stringify({...local(),notifications:data.notifications}));
        }
      }
      Object.assign(data,data.directory.find(p=>p.id==='owner'));
    }
    if(role==='owner' && data.directory.find(p=>p.id==='owner')?.active===false)return {...data,role,blocked:true};
    return {...data,role};
  }
  const profile=await check(client.from('profiles').select('*').single());
  if(!['owner','centre','admin'].includes(profile.role)) throw Error('Unknown profile role. Contact your administrator.');
  if(profile.active===false)return profile;
  const sources=[...tables,'payments','settings','inspection_reports','invoice_items','reviews'];
  if(profile.role==='owner'){
    await check(client.rpc('ev_reminders'));
    sources.push('documents','maintenance_schedules','support_tickets','notifications');
  }
  if(profile.role==='admin')sources.push('directory','audit_logs','support_tickets','technicians');
  if(profile.role==='centre')sources.push('technicians','contacts');
  let adminUpgradeRequired=false;
  const entries=await Promise.all(sources.map(async name=>{
    if(name==='settings')return [name,await check(client.from('portal_settings').select('*').single())];
    if(name==='directory'){
      try{return [name,await readPages(()=>client.rpc('ev_admin_directory',{},{count:'exact'}).order('id'))]}
      catch(e){if(e.code!=='PGRST202')throw e;}
    }
    if(name==='vehicles' && profile.role==='admin'){
      try{return [name,await readPages(()=>client.rpc('ev_admin_vehicles',{},{count:'exact'}).order('id'))]}
      catch(e){if(e.code!=='PGRST202')throw e;adminUpgradeRequired=true;}
    }
    const rpc={directory:'ev_directory',contacts:'ev_contacts',vehicles:profile.role==='owner'?'ev_my_vehicles':null}[name];
    const columns=name==='vehicles' ? (profile.role==='admin'?'id,name,registration,created_at':'id,name,registration') : '*';
    const key=['contacts','invoices','reviews','inspection_reports','service_records'].includes(name)?'booking_id':'id';
    return [name,await readPages(()=>{
      const query=rpc?client.rpc(rpc,{},{count:'exact'}):client.from(name).select(columns,{count:'exact'});
      if(['audit_logs','support_tickets','notifications'].includes(name))query.order('created_at',{ascending:false});
      return query.order(key);
    })];
  }));
  return {...Object.fromEntries(entries),...profile,adminUpgradeRequired};
}
export async function add(table,values) {
  if(incomplete) throw Error("Supabase configuration required.");
  if(client) return check(client.from(table).insert(values).select('id').single());
  const db=local();
  const row={...values,id:crypto.randomUUID(),created_at:new Date().toISOString()};
  if(table==='vehicles'){
    const plate=s=>s.replaceAll(' ','').toUpperCase();
    if(db.vehicles.some(v=>plate(v.registration)===plate(row.registration) || (row.vin && row.vin===v.vin))) throw Error('Registration or VIN already exists.');
  }else{
    if(!db.settings.booking_open)throw Error('New bookings paused.');
    validateSlot(db,row,row.appointment);
    row.currency=db.service_centres.find(c=>c.id===row.centre_id).currency||'INR';
    row.status=stages[0];
    notifyOwner(db,row.service+' - '+row.status);
    row.created_at=new Date().toISOString();
  }
  db[table].push(row);
  localStorage.setItem(storageKey,JSON.stringify(db));
  return row;
}
export async function advance(params,role,centre) {
  if(incomplete) throw Error("Supabase configuration required.");
  if(client) return check(client.rpc('ev_work',params));
  const db=local();
  const {job,target,worker,charge,settled,parts=[]}=params;
  const b=db.service_bookings.find(x=>x.id===job);

  if(!b || !actions(b,role).includes(target) || (role==='centre' && b.centre_id!==centre))throw Error('Stage changed. Refresh and retry.');
  if(target==='Vehicle received'){
    const tech=availableStaff(db).find(t=>t.id===worker && t.centre_id===b.centre_id);
    if(!tech)throw Error('Select an available technician.');
    b.technician=tech.name;
    b.technician_id=worker;
  }
  if(target==='Awaiting approval'){
    if(!params.note?.trim() || !(charge>0) || !(Date.parse(params.eta)>=Math.max(Date.now(),Date.parse(b.appointment))))throw Error('Enter a diagnosis, estimate and valid delivery time.');
    if(partsCost(parts)>Math.round(charge*100))throw Error('Parts exceed estimate.');
    db.inspection_reports=(db.inspection_reports??[]).filter(r=>r.booking_id!==job);
    db.inspection_reports.push({booking_id:job,findings:params.note,parts});
    b.discount=params.rebate||0;
    b.tax_rate=params.tax||0;
    if(Math.round((charge+b.discount-includedTax(charge,b.tax_rate))*100)<partsCost(parts))throw Error('Parts exceed pre-tax subtotal.');
    b.estimate=charge;
    b.estimated_completion=params.eta;
  }
  if(target==='Completed' && b.estimate!=null && Number(b.estimate)!==charge)throw Error('Invoice must match approved estimate.');
  if(target==='Repair approved' && Number(b.estimate)!==charge)throw Error('Estimate changed. Refresh before approval.');
  if(target==='Ready for Pickup' && !params.note?.trim())throw Error('Quality check notes required.');
  if(role==='admin')db.audit_logs.unshift({id:crypto.randomUUID(),action:'admin_service_status',actor_id:'admin',subject_id:job,created_at:new Date().toISOString()});
  b.status=target;
  notifyOwner(db,b.service+' - '+target);
  const now=new Date().toISOString();
  db.service_stage_updates.push({booking_id:job,status:target,created_at:now,remarks:target==="Awaiting approval"?(b.currency||'INR')+' '+charge+' - '+params.note:params.note});
  if(target==='Completed'){
    if(!(charge>0)) throw Error('Enter a valid charge.');
    db.service_records.push({booking_id:job,completed_at:now});
    const lines=[...(db.inspection_reports?.find(r=>r.booking_id===job)?.parts??[])];
    const tax_amount=includedTax(charge,b.tax_rate||0);
    const labour=(Math.round((charge+(b.discount||0)-tax_amount)*100)-partsCost(lines))/100;
    if(labour>0)lines.push({description:'Service and labour',quantity:1,unit_price:labour});
    (db.invoice_items??=[]).push(...lines.map(line=>({...line,booking_id:job})));
    if(settled)db.payments.push({booking_id:job,currency:b.currency,amount:charge,status:'paid',created_at:now});
    notifyOwner(db,'Invoice issued - '+(b.currency||'INR')+' '+charge);
    db.invoices.push({booking_id:job,currency:b.currency,invoice_no:db.invoices.length+1,discount:b.discount,tax_rate:b.tax_rate,tax_amount,amount:charge,paid:settled});
  }
  localStorage.setItem(storageKey,JSON.stringify(db));
}

export async function vehicleAction(action,id,values={}) {
  if(incomplete) throw Error('Supabase configuration required.');
  if(client) {
    if(action==='default')return check(client.from('profiles').update({default_vehicle_id:id}).eq('id',values.profile).select('id').single());
    if(action==='delete')return check(client.rpc('ev_delete_vehicle',{vehicle:id}));
    return check(client.from('vehicles').update(values).eq('id',id).select('id').single());
  }
  const db=local();
  const car=db.vehicles.find(v=>v.id===id);
  if(!car)throw Error('Vehicle unavailable.');
  if(action==='default') db.default_vehicle_id=id;
  else if(action==='delete'){
    if([db.service_bookings,db.documents,db.maintenance_schedules].some(rows=>rows?.some(r=>r.vehicle_id===id)))
      throw Error('Linked bookings, maintenance or documents prevent deletion.');
    if(db.default_vehicle_id===id)db.default_vehicle_id=null;
    db.vehicles=db.vehicles.filter(v=>v.id!==id);
  }else{
    const plate=v=>v.registration.replaceAll(' ','').toUpperCase();
    if(db.vehicles.some(v=>v.id!==id && (plate(v)===plate(values) || (values.vin && v.vin===values.vin))))throw Error('Registration or VIN already exists.');
    Object.assign(car,values);
  }
  localStorage.setItem(storageKey,JSON.stringify(db));
}

const bucket=()=>client.storage.from('smartev-private');
export async function attach(profile,vehicle,kind,file){
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}[file.type];
  if(!ext || (kind==='photo' && ext==='pdf') || !file.size || file.size>5*1024*1024)throw Error('Choose an image or RC PDF up to 5 MB.');
  const path=(profile||'demo')+'/'+kind+'_'+crypto.randomUUID()+'.'+ext;
  const record={vehicle_id:vehicle,object_path:path};
  if(client){
    await check(bucket().upload(path,file));
    try{await check(client.from('documents').insert(record));}
    catch(error){await bucket().remove([path]);throw error;}
  }else if(demo){
    if(file.size>1024*1024)throw Error('Use a file under 1 MB in local demo mode.');
    const content=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(file);
    });
    const db=local();
    (db.documents??=[]).push({...record,id:crypto.randomUUID(),content});
    localStorage.setItem(storageKey,JSON.stringify(db));
  }
}
export async function documentUrl(doc){
  if(demo)return doc.content;
  return (await check(bucket().createSignedUrl(doc.object_path,120))).signedUrl;
}
export async function removeDocument(doc){
  if(client){
    await check(bucket().remove([doc.object_path]));
    await check(client.from('documents').delete().eq('id',doc.id));
  }else if(demo){
    const db=local();
    db.documents=db.documents.filter(d=>d.id!==doc.id);
    localStorage.setItem(storageKey,JSON.stringify(db));
  }
}

export function actions(b,role){
  if(role==='owner'){
    if(['Pending Approval','Confirmed'].includes(b.status))return ['Cancelled'];
    if(b.status==='Awaiting approval')return ['Repair approved','Revision requested'];
    if(b.status==='Ready for Pickup')return ['Delivered'];
    return [];
  }
  if(!['centre','admin'].includes(role))return [];
  if(b.status==='Pending Approval')return ['Confirmed','Rejected'];
  if(b.status==='Revision requested')return ['Awaiting approval'];
  if(['Awaiting approval','Ready for Pickup'].includes(b.status))return [];
  const index=stages.indexOf(b.status);
  return index>=0 && stages[index+1]?[stages[index+1]]:[];
}

export async function slots(centre,day){
  if(client)return check(client.rpc('ev_slots',{location_id:centre.id,visit_day:day}));
  const db=local();
  return Array.from({length:(centre.closes??18)-(centre.opens??9)},(_,i)=>{
    const slot_time=new Date(day+'T'+String((centre.opens??9)+i).padStart(2,'0')+':00:00+05:30').toISOString();
    const occupied=db.service_bookings.filter(b=>b.centre_id===centre.id && b.appointment===slot_time && !['Cancelled','Rejected'].includes(b.status));
    return {slot_time,remaining:Date.parse(slot_time)<=Date.now()?0:Math.max(0,(centre.capacity??1)-occupied.length)};
  });
}

export async function moveBooking(b,replacement){
  if(client)return check(client.rpc('ev_reschedule',{job:b.id,original:b.appointment,replacement}));
  const db=local();
  const row=db.service_bookings.find(x=>x.id===b.id);
  if(!row || row.appointment!==b.appointment || !['Confirmed','Pending Approval'].includes(row.status))throw Error('Booking changed.');
  validateSlot(db,row,replacement);
  notifyOwner(db,'Appointment rescheduled for approval');
  row.appointment=replacement;
  row.status='Pending Approval';
  db.service_stage_updates.push({booking_id:b.id,status:'Rescheduled',created_at:new Date().toISOString(),remarks:new Date(replacement).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'});
  localStorage.setItem(storageKey,JSON.stringify(db));
}

const photos=()=>client.storage.from('smartev-jobs');
export async function jobPhoto(id,file){
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
  if(!ext || !file.size || file.size>(demo?1:5)*1048576)throw Error('Choose a smaller JPEG, PNG or WebP image.');
  if(client)return check(photos().upload(id+'/'+crypto.randomUUID()+'.'+ext,file));
  const image=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file);
  });
  const db=local();
  const row=db.service_bookings.find(b=>b.id===id);
  (row.photos??=[]).push(image);
  localStorage.setItem(storageKey,JSON.stringify(db));
}
export async function photoLinks(id){
  if(demo)return local().service_bookings.find(b=>b.id===id)?.photos??[];
  const files=await check(photos().list(id));
  return Promise.all(files.map(async f=>(await check(photos().createSignedUrl(id+'/'+f.name,120))).signedUrl));
}

export const partsCost=parts=>parts.reduce((n,x)=>n+x.quantity*Math.round(x.unit_price*100),0);
export function technicianName(name,role){
  if(!name || role!=='admin')return name;
  return 'Er. '+name.trim().replace(/^(?:er\.?\s+)+/i,'');
}
export function availableStaff(data){
  const busy=new Set(data.service_bookings.filter(b=>['Vehicle received','Inspection','Awaiting approval','Revision requested','Repair approved','In Progress','Quality Check'].includes(b.status)).map(b=>b.technician_id));
  return (data.technicians??[]).filter(t=>t.available && !busy.has(t.id));
}
function validateSlot(db,row,time){
  const c=db.service_centres.find(x=>x.id===row.centre_id);
  const hour=new Date(Date.parse(time)+19800000).getUTCHours();
  const others=db.service_bookings.filter(x=>x.appointment===time && !['Cancelled','Rejected'].includes(x.status));
  if(!c || c.active===false || !(Date.parse(time)>Date.now()) || hour<(c.opens??9) || hour>=(c.closes??18)
    || others.some(x=>x.vehicle_id===row.vehicle_id) || others.filter(x=>x.centre_id===row.centre_id).length>=(c.capacity??1))throw Error('Slot unavailable.');
}

export async function manage(data,action,id,values={}){
  if(data.role!=='centre')throw Error('Centre access required.');
  const centre=data.centre_id;
  if(client){
    if(action==='pay')return check(client.rpc('ev_collect',{job:id}));
    if(action==='add')return check(client.from('technicians').insert({centre_id:centre,...values}));
    const table=action==='settings'?'service_centres':'technicians';
    return check(client.from(table).update(values).eq('id',id).select('id').single());
  }
  const db=local();
  const team=db.technicians??=[];
  if(action==='settings')Object.assign(db.service_centres.find(c=>c.id===centre),values);
  else if(action==='add')team.push({created_at:new Date().toISOString(),centre_id:centre,id:crypto.randomUUID(),available:true,...values});
  else if(action==='pay'){
    const inv=db.invoices.find(i=>i.booking_id===id);
    if(!inv || inv.paid || !db.service_bookings.some(b=>b.id===id && b.centre_id===centre))throw Error('Payment unavailable.');
    inv.paid=true;
    notifyOwner(db,'Payment received - '+(inv.currency||'INR')+' '+inv.amount);
    db.payments.push({booking_id:id,currency:inv.currency,amount:inv.amount,status:'paid',created_at:new Date().toISOString()});
  }else Object.assign(team.find(t=>t.id===id && t.centre_id===centre),values);
  localStorage.setItem(storageKey,JSON.stringify(db));
}

export async function adminSave(data,operation,args){
  if(data.role!=='admin'||incomplete)throw Error('Administrator required.');
  if(operation==='ev_admin_centre' && !args.subject && args.currency==='INR' && client){
    const {subject,currency,...details}=args;
    return check(client.rpc('ev_indian_centre',details));
  }
  if(client){const {currency,...payload}=args;return check(client.rpc(operation,payload));}
  const db=local();
  let id=args.subject||args.ticket||'admin';
  const now=new Date().toISOString();
  if(operation==='ev_admin_profile'){
    const p=db.directory.find(x=>x.id===id);
    if(!p || p.role==='admin' || !['owner','centre'].includes(args.new_role))throw Error('Cannot change administrator access.');
    Object.assign(p,{full_name:args.display_name,phone:args.mobile,active:args.enabled,role:args.new_role,centre_id:args.centre});
  }else if(operation==='ev_admin_centre'){
    if(db.service_centres.some(x=>x.id!==args.subject && x.name===args.title))throw Error('This centre already exists.');
    const values={name:args.title,address:args.street,phone:args.mobile,active:args.enabled,opens:args.opening,closes:args.closing,capacity:args.bays,rates:args.prices};
    if(args.subject)Object.assign(db.service_centres.find(c=>c.id===id),values);
    else {id=crypto.randomUUID();db.service_centres.push({...values,currency:args.currency||'INR',id,created_at:now});}
  }else if(operation==='ev_reply'){
    const ticket=db.support_tickets.find(x=>x.id===id && x.status==='open');
    if(!ticket || !args.answer.trim())throw Error('Check the ticket and reply.');
    notifyOwner(db,'Support replied to your ticket');
    Object.assign(ticket,{status:'resolved',reply:args.answer});
  }else if(operation==='ev_admin_settings'){
    db.settings={booking_open:args.accepting,announcement:args.message};
  }else throw Error('Unknown operation.');
  db.audit_logs.unshift({id:crypto.randomUUID(),actor_id:'admin',subject_id:id,action:operation,created_at:now});
  localStorage.setItem(storageKey,JSON.stringify(db));
}

function notifyOwner(db,message,schedule_id=null){
  db.notifications.unshift({id:crypto.randomUUID(),message,schedule_id,is_read:false,created_at:new Date().toISOString()});
}
export async function aftercare(data,action,values={}){
  if(incomplete || data.role!=='owner')throw Error('Owner account required.');
  if(client){
    if(action==='profile')return check(client.from('profiles').update(values).eq('id',data.id).select('id').single());
    if(action==='complete')return check(client.from('maintenance_schedules').update({completed_at:new Date().toISOString()}).eq('id',values.id).select('id').single());
    if(action==='read'){
      let q=client.from('notifications').update({is_read:true}).eq('recipient_id',data.id);
      return check(values.id?q.eq('id',values.id):q.eq('is_read',false));
    }
    return check(client.from(action).insert(values));
  }
  const db=local();
  const now=new Date().toISOString();
  if(action==='profile'){
    Object.assign(db.directory.find(p=>p.id==='owner'),values);
    db.default_vehicle_id=values.default_vehicle_id;
    delete db.directory.find(p=>p.id==='owner').default_vehicle_id;
  }else if(action==='complete'){
    db.maintenance_schedules.find(m=>m.id===values.id).completed_at=now;
    db.notifications=db.notifications.filter(n=>n.schedule_id!==values.id);
  }else if(action==='read'){
    for(const n of db.notifications)if(!values.id||n.id===values.id)n.is_read=true;
  }else{
    db[action]??=[];
    if(action==='reviews' && db.reviews.some(r=>r.booking_id===values.booking_id))throw Error('Already reviewed.');
    db[action].unshift({id:crypto.randomUUID(),owner_id:'owner',created_at:now,status:'open',...values});
  }
  localStorage.setItem(storageKey,JSON.stringify(db));
}
export async function saveAvatar(data,file){
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
  if(!ext || file.size>1048576 || !file.size)throw Error('Choose a JPEG, PNG or WebP up to 1 MB.');
  if(demo)return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);
  });
  const path=data.id+'/avatar_'+crypto.randomUUID()+'.'+ext;
  await check(bucket().upload(path,file));
  return path;
}

export async function createManagedRecord(kind,values){
 if(client){
  if(kind==='vehicle')return check(client.rpc('ev_register_vehicle',values));
  const {error}=await client.functions.invoke('invite-customer',{body:values});
  if(error)throw Error(await error.context?.json?.().then(x=>x.message).catch(()=>null)||'Customer invitation failed. Check the invite-customer function.');
  return;
 }
 if(!demo)throw Error('Supabase configuration required.');
 const db=local(),id=crypto.randomUUID(),created_at=new Date().toISOString();
 if(kind==='vehicle'){
  if(db.vehicles.some(v=>v.registration===values.plate.toUpperCase()))throw Error('Registration already exists');
  db.vehicles.push({id,created_at,name:values.model,owner_id:values.customer,registration:values.plate.toUpperCase()});
 }else{
  db.directory.push({id,created_at,full_name:values.name,phone:values.phone,email:values.email,role:'owner',active:true});
 }
 localStorage.setItem(storageKey,JSON.stringify(db));
}

export async function instantSignupAvailable(signal){
  const res=await fetch(new URL('/auth/v1/settings',url),{headers:{apikey:key},cache:'no-store',signal});
  if(!res.ok)throw Error('Cannot check signup availability.');
  const settings=await res.json();
  return settings.mailer_autoconfirm===true && settings.external?.email===true && !settings.disable_signup;
}
