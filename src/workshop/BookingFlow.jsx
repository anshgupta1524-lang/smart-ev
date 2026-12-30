import {money} from './billing';
import { Parts } from './Centre';
import { availableStaff, technicianName } from './data';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SERVICE_TYPES } from '@/components/ev/presentation';
import { add,slots,moveBooking,advance,actions,jobPhoto,photoLinks,demo,stages } from './data';

const ist = value=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST';
const today = ()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
function Calendar({centre,value,onChange,revision}){
  const [day,setDay]=useState(value?new Date(Date.parse(value)+19800000).toISOString().slice(0,10):'');
  const [rows,setRows]=useState([]);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!day || !centre)return;
    let active=true;
    slots(centre,day).then(list=>{
      if(!active)return;
      setRows(list);setError('');
      if(value && !list.some(r=>r.slot_time===value && r.remaining))onChange('');
    }).catch(e=>{if(active){setRows([]);setError(e.message);onChange('');}});
    return ()=>{active=false;};
  },[day,centre?.id,revision,retry]);
  return <div className="grid gap-3">
    <label>Visit date · IST<input type="date" name="day" min={today()} value={day} required
      onChange={e=>{setRows([]);setDay(e.target.value);onChange('');}}/></label>
    {error && <p role="alert">{error}</p>}
    {day && <div className="bar">
      {rows.map(r=><button key={r.slot_time} type="button" aria-pressed={value===r.slot_time}
        className={value===r.slot_time?'':'quiet'} disabled={!r.remaining}
        onClick={()=>onChange(r.slot_time)}>
        {new Date(r.slot_time).toLocaleTimeString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})}
        {r.remaining?' · '+r.remaining+' left':' · unavailable'}
      </button>)}
      <button className="quiet" type="button" onClick={()=>setRetry(x=>x+1)}>Refresh slots</button>
    </div>}
  </div>;
}

export function BookingFlow({data,chosen,run}){
  const centres=data.service_centres.filter(c=>c.active!==false);
  const [step,setStep]=useState(0);
  const [vehicle,setVehicle]=useState(chosen||data.default_vehicle_id||data.vehicles[0]?.id);
  const [location,setLocation]=useState(centres[0]?.id);
  const [service,setService]=useState(SERVICE_TYPES[0]);
  const [time,setTime]=useState('');
  const [issue,setIssue]=useState('');
  const [file,setFile]=useState(null);
  const [receipt,setReceipt]=useState(null);
  const centre=centres.find(c=>c.id===location);
  const car=data.vehicles.find(v=>v.id===vehicle);
  if(data.settings?.booking_open===false)return <p>New bookings are temporarily paused.</p>;
  if(!data.vehicles.length)return <Link to="/vehicles">Add your first vehicle to book a service</Link>;
  if(!centres.length)return <p>No centres currently accepting bookings.</p>;
  if(receipt)return <article className="panel">
    <h2>Appointment request received</h2><p>Reference · {receipt.id}</p>
    <p>{car?.registration} · {service} · {centre?.name}</p><p>{ist(time)} · Pending Approval</p>
    <Link to="/tracking">Track request</Link>
    <button type="button" onClick={()=>{setStep(0);setReceipt(null);setTime('');setIssue('');setFile(null);}}>Book another visit</button>
  </article>;
  function submit(e){
    e.preventDefault();
    if(step<3){setStep(step+1);return;}
    run(async()=>{
      if(!(Date.parse(time)>Date.now()))throw Error('Choose a future slot.');
      const saved=await add('service_bookings',{vehicle_id:vehicle,centre_id:location,service,appointment:time,issue:issue.trim()});
      setReceipt(saved);
      if(file)try{await jobPhoto(saved.id,file);}catch{throw Error('Booking saved. Retry the image upload from Bookings.');}
    },'Booking requested');
  }
  return <div className="service-booking"><form className="panel" onSubmit={submit}>
    <ol className="stepper">{['Vehicle & Service','Appointment','Problem','Confirmation'].map((name,i)=><li key={name} className={step>=i?'done':''} aria-current={step===i?'step':undefined}><b>{i+1}</b>{name}</li>)}</ol>
    {step===0 && <div className="appointment"><div>
      <label>Vehicle<select name="vehicle_id" value={vehicle} onChange={e=>setVehicle(e.target.value)}>
        {!car && <option value={vehicle}>Choose a vehicle</option>}
        {data.vehicles.map(v=><option key={v.id} value={v.id}>{v.name} · {v.registration}</option>)}
      </select></label>
      <label>Service<select value={service} onChange={e=>setService(e.target.value)}>{SERVICE_TYPES.map(s=><option key={s}>{s}</option>)}</select></label>
    </div><div>
      <label>Service centre<select value={location} onChange={e=>{setLocation(e.target.value);setTime('');}}>
        {centres.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
      <p>{[centre?.address,centre?.phone].filter(Boolean).join(' · ')} {centre?.opens??9}:00 – {centre?.closes??18}:00 IST</p>
      {centre?.rates?.[service]!=null && <p>Starting price - {money(centre.rates[service],centre.currency)}</p>}
    </div></div>}
    {step===1 && <>
      <Calendar centre={centre} value={time} onChange={setTime} revision={data}/>
    </>}
    {step===2 && <>
      <label>Symptoms or requests<textarea placeholder="Describe the problem, when it started and any warning lights." className="block w-full rounded-lg border p-3" rows={4} maxLength={2000} value={issue} onChange={e=>setIssue(e.target.value)}/></label>
      <label>Issue photo · optional ({demo?1:5} MB)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files[0])}/></label>
      {file?.name}
    </>}
    {step===3 && <><p>{car?.name} · {car?.registration}</p><p>{service} · {centre?.name}</p><strong>{ist(time)}</strong><p>{issue} {file?.name}</p><p>The centre will send a repair estimate after inspection.</p></>}
    <div className="bar">
      {step===0 && <Link to="/">Cancel</Link>}
      {step>0 && <button type="button" className="quiet" onClick={()=>setStep(step-1)}>Back</button>}
      <button disabled={!car || !centre || (step>0 && !time)}>{step===3?'Request booking':'Continue'}</button>
    </div>
  </form></div>;
}

const labels={'Confirmed':'Approve','Vehicle received':'Receive vehicle','Inspection':'Start inspection','Awaiting approval':'Send estimate','Repair approved':'Approve repair','Revision requested':'Request revision','Delivered':'Confirm delivery','Completed':'Complete and invoice','Cancelled':'Cancel booking','Rejected':'Reject'};
export function Tracking({b,data,run,centre}){
  const [replacement,setReplacement]=useState('');
  const [images,setImages]=useState([]);
  const targets=data.adminUpgradeRequired?[]:actions(b,data.role);
  const updates=data.service_stage_updates.filter(x=>x.booking_id===b.id).sort((a,b)=>a.created_at.localeCompare(b.created_at));
  const index=stages.indexOf(b.status==='Revision requested'?'Awaiting approval':b.status);
  const estimate=targets.includes('Awaiting approval');
  const free=availableStaff(data).filter(t=>t.centre_id===b.centre_id);
  const quality=targets.includes('Ready for Pickup');
  const billing=targets.includes('Completed');
  function progress(e){
    e.preventDefault();
    const target=e.nativeEvent.submitter?.value;
    if(!targets.includes(target))return;
    if(['Cancelled','Repair approved','Delivered'].includes(target) && !confirm(labels[target]+'?'))return;
    const v=Object.fromEntries(new FormData(e.currentTarget));
    const parts=JSON.parse(v.parts||'[]');
    const subtotal=parts.reduce((n,i)=>n+i.quantity*Math.round(i.unit_price*100),0);
    run(async()=>{
      if(parts.some(i=>!i.description.trim()))throw Error('Enter a description for each part.');
      if(estimate && subtotal>Math.round(Number(v.amount)*100))throw Error('Parts exceed estimate.');
      await advance({job:b.id,target,worker:v.worker||null,rebate:Number(v.rebate||0),tax:Number(v.tax||0),parts:JSON.parse(v.parts||"[]"),charge:target==='Repair approved'?Number(b.estimate):v.amount?Number(v.amount):null,
      settled:!!v.paid,note:v.note?.trim()||null,eta:v.eta?new Date(v.eta+':00+05:30').toISOString():null},data.role,centre);
    },'Stage saved');
  }
  async function showPhotos(){
    const result=await photoLinks(b.id);
    setImages(result);
    if(!result.length)throw Error('No photos attached yet.');
  }
  return <>
    {b.issue && <p>Issue · {b.issue}</p>}
    {b.technician && <p>Technician · {technicianName(b.technician,data.role)}</p>}
    {b.estimate!=null && <strong>Repair estimate · {money(b.estimate,b.currency)} · Expected delivery {ist(b.estimated_completion)}</strong>}
    {b.estimate!=null && !data.invoices.some(i=>i.booking_id===b.id) && <p>Included discount: {money(b.discount||0,b.currency)}{b.currency==='INR'?' | GST included: '+(b.tax_rate||0)+'%':''}</p>}
    {index>=0 && <ol className="ev-progress" aria-label="Service progress">
      {stages.map((title,i)=>{
        const current=index;
        return <li key={title} aria-current={i===current?'step':undefined} className={i<=current?'reached':''}>
         <b aria-hidden="true">{i<current||index===stages.length-1?'\u2713':i+1}</b>{title}
        </li>
      })}
    </ol>}
    <details><summary>Service timeline</summary>
      <ol className="ml-2 border-l-2 border-primary pl-4">
        <li>{ist(b.created_at)} · Requested</li>
        {updates.map((u,i)=><li className="mt-3" key={u.id||i}><b>{u.status}</b> · {ist(u.created_at)}<p>{u.remarks}</p></li>)}
      </ol>
    </details>
    {targets.includes('Cancelled') && <details><summary>Reschedule appointment</summary>
      <Calendar centre={data.service_centres.find(c=>c.id===b.centre_id)} value={replacement} onChange={setReplacement} revision={data}/>
      <button disabled={!replacement} onClick={()=>run(async()=>{await moveBooking(b,replacement);setReplacement('');},'Rescheduled for approval')}>Save new slot</button>
    </details>}
    {!!targets.length && <form className="bar" key={b.status} onSubmit={progress}>
      {targets.includes('Vehicle received') && <label>Technician<select name="worker" required defaultValue="">
        <option value="">Select technician</option>
        {free.map(t=><option key={t.id} value={t.id}>{technicianName(t.name,data.role)}</option>)}
      </select>{!free.length && (data.role==='admin'?<small>Ask this centre to make a technician available.</small>:<Link to="/team">Manage available technicians</Link>)}</label>}
      {estimate && <Parts code={b.currency} initial={data.inspection_reports.find(r=>r.booking_id===b.id)?.parts}/>}
      {(estimate||billing) && <label>{billing?'Invoice':'Estimate'} ({b.currency||'INR'}, final total)<input name="amount" placeholder="Enter final amount" type="number" min=".01" step=".01" max="99999999.99" required defaultValue={billing?b.estimate:undefined} readOnly={billing && b.estimate!=null}/></label>}
      {estimate && <label>Discount included<input name="rebate" placeholder="Enter discount amount" type="number" min="0" max="99999999" step=".01" defaultValue="0"/></label>}
      {estimate && b.currency==='INR' && <label>GST included (%)<input name="tax" placeholder="Enter GST percentage" type="number" min="0" max="100" step=".01" defaultValue="0"/></label>}
      {estimate && <label>Expected delivery · IST<input name="eta" type="datetime-local" required/></label>}
      {billing && data.role==='centre' && <label><input name="paid" type="checkbox"/> Paid</label>}
      <label>{estimate?'Diagnosis':quality?'Quality check notes':'Remarks'}<input name="note" placeholder={estimate?"Describe findings and required repairs":quality?"Enter checks performed and results":"Add a service update"} maxLength={1800} required={estimate||quality}/></label>
      {targets.map(t=><button key={t} value={t} className={['Cancelled','Rejected','Revision requested'].includes(t)?'quiet':''}>{labels[t]||'Move to '+t}</button>)}
    </form>}
    {data.role!=='admin' && <details><summary>Service photos</summary>
      <button className="quiet" onClick={()=>run(showPhotos)}>Load photos</button>
      {index>=0 && b.status!=='Completed' && <label>Attach image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
        const file=e.target.files[0];e.target.value='';
        if(file)run(async()=>{await jobPhoto(b.id,file);await showPhotos();},'Photo saved');
      }}/></label>}
      {images.map(url=><img key={url} src={url} alt="Service evidence" className="max-h-56 rounded-lg"/>)}
    </details>}
  </>;
}
