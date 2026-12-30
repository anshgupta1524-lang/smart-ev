import {PageList} from './Pager';
import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {aftercare,saveAvatar,documentUrl,demo} from './data';

const day=ms=>new Date(ms+19800000).toISOString().slice(0,10);
const stamp=t=>new Date(t).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});
function Maintenance({data,run}){
  const today=day(Date.now());
  const [month,setMonth]=useState(today.slice(0,7));
  const [id,setId]=useState(data.default_vehicle_id||data.vehicles[0]?.id);
  const car=data.vehicles.find(v=>v.id===id);
  if(!car)return <Link to="/vehicles">Add a vehicle first</Link>;
  const appointments=data.service_bookings.filter(b=>b.vehicle_id===id).map(b=>b.id);
  const last=data.service_records.filter(r=>appointments.includes(r.booking_id)).map(r=>r.completed_at).sort().at(-1);
  const base=last||car.purchase_date;
  const due=day((base?Date.parse(base):Date.now())+180*86400000);
  const milestones=[['Insurance',car.insurance_until],['Vehicle warranty',car.warranty_until],['Battery warranty',car.battery_warranty_until]]
    .filter(([,d])=>d).map(([title,due_date])=>({title,due_date}));
  const schedules=data.maintenance_schedules.filter(m=>m.vehicle_id===id);
  const rows=[...milestones,...schedules].sort((a,b)=>a.due_date.localeCompare(b.due_date));
  const state=m=>m.completed_at?'Completed':m.due_date<today?'Overdue':m.due_km && car.odometer_km>=m.due_km?'Mileage reached':m.due_date===today?'Due today':'Upcoming';
  const urgent=rows.filter(m=>['Overdue','Mileage reached','Due today'].includes(state(m)));
  const calendar=rows.filter(m=>m.due_date.startsWith(month));
  return <>
    <div className="bar my-4">
      <label>Vehicle<select value={id} onChange={e=>setId(e.target.value)}>{data.vehicles.map(v=><option key={v.id} value={v.id}>{v.registration} · {v.name}</option>)}</select></label>
      <label>Calendar month<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>
    </div>
    <p>{urgent.length} due or overdue · {calendar.length} events this month</p>
    {calendar.length===0 && !urgent.length && <p>No reminders for this month.</p>}
    {[...new Set([...urgent,...calendar])].map(m=><section className="panel" key={m.id||m.title}>
      <h2>{m.title} · {state(m)}</h2>
      <p>{m.due_date} {m.due_km?'or '+m.due_km+' km':''}</p>
      {!m.completed_at && <div className="bar">
        <Link to={'/book-service?vehicle='+id}>Book service</Link>
        {m.id && <button onClick={()=>run(()=>aftercare(data,'complete',m),'Reminder completed')}>Mark complete</button>}
      </div>}
    </section>)}
    <form className="panel" key={id} onSubmit={e=>{
      e.preventDefault();
      const v=Object.fromEntries(new FormData(e.currentTarget));
      run(async()=>{
        await aftercare(data,'maintenance_schedules',{vehicle_id:id,title:v.title.trim(),due_date:v.due,due_km:v.km?Number(v.km):null});
        setMonth(v.due.slice(0,7));
      },'Reminder saved');
    }}>
      <h2>Add maintenance reminder</h2>
      <p>Example interval · 180 days from {last?'last recorded service':base?'purchase':'today'} or 10,000 km from the current reading. Adjust to your service manual.</p>
      <label>Reminder<input required name="title" placeholder="e.g. Battery check" maxLength={120} defaultValue="General service"/></label>
      <label>Due date<input type="date" name="due" required defaultValue={due}/></label>
      <label>Due at km<input name="km" placeholder="e.g. 15000" type="number" min="1" max="2147483647" defaultValue={car.odometer_km!=null?car.odometer_km+10000:''}/></label>
      <button>Save reminder</button>
    </form>
  </>;
}

function Profile({data,run}){
  const [avatar,setAvatar]=useState('');
  useEffect(()=>{
    if(!data.avatar_path)return;
    let active=true;
    const load=()=>documentUrl({object_path:data.avatar_path,content:data.avatar_path}).then(url=>{if(active)setAvatar(url);}).catch(()=>setAvatar(''));
    load();const timer=demo?null:setInterval(load,100000);
    return ()=>{active=false;clearInterval(timer);};
  },[data.avatar_path]);
  return <>
    <form className="panel" onSubmit={e=>{
      e.preventDefault();
      const form=e.currentTarget,v=Object.fromEntries(new FormData(form));
      run(async()=>{
        const changes={full_name:v.name.trim(),phone:v.phone||null,address:v.address.trim(),email_alerts:!!v.email,default_vehicle_id:v.vehicle||null};
        if(!changes.full_name)throw Error('Enter your name.');
        if(v.avatar.size)changes.avatar_path=await saveAvatar(data,v.avatar);
        await aftercare(data,'profile',changes);
        form.elements.namedItem('avatar').value='';
      },'Profile saved');
    }}>
      {avatar && <img src={avatar} alt="Profile" className="size-20 rounded-full object-cover"/>}
      <label>Profile picture<input type="file" name="avatar" accept="image/png,image/jpeg,image/webp"/></label>
      <label>Full name<input required name="name" placeholder="Enter full name" maxLength={100} defaultValue={data.full_name??''}/></label>
      <label>Phone<input name="phone" placeholder="Enter 10-digit mobile number" pattern="([+]91)?[6-9][0-9]{9}" defaultValue={data.phone??''}/></label>
      <label>Address<input name="address" placeholder="Street, city and PIN code" maxLength={500} defaultValue={data.address??''}/></label>
      <label>Default vehicle<select name="vehicle" defaultValue={data.default_vehicle_id||''}><option value="">No preference</option>{data.vehicles.map(v=><option key={v.id} value={v.id}>{v.registration}</option>)}</select></label>
      <label><input type="checkbox" name="email" defaultChecked={data.email_alerts??true}/> Queue email alerts</label>
      <small>In-app alerts are active. Email delivery requires a configured sender.</small>
      <button>Save profile</button>
    </form>
    {!demo && <Link to="/account">Password and deactivation</Link>}
    <details className="panel"><summary>Account deletion</summary>
      <p>Send a request for administrator review. Your account stays active until the request is processed.</p>
      <button onClick={()=>{if(confirm('Request account deletion?'))run(()=>aftercare(data,'support_tickets',{message:'Account deletion requested. Please review retained service records.'}),'Deletion request submitted');}}>Request deletion</button>
    </details>
  </>;
}

export function Review({b,data,run}){
  const review=data.reviews.find(r=>r.booking_id===b.id);
  if(b.status!=='Completed'||data.role!=='owner')return null;
  if(review)return <p>Your rating · {review.rating}/5 · {review.feedback}</p>;
  return <details><summary>Rate this service</summary>
    <form className="grid gap-3" onSubmit={e=>{
      e.preventDefault();
      const v=Object.fromEntries(new FormData(e.currentTarget));
      run(()=>aftercare(data,'reviews',{booking_id:b.id,rating:Number(v.rating),feedback:v.feedback.trim()}),'Review saved');
    }}>
      <label>Rating<select name="rating">{[5,4,3,2,1].map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Feedback<input name="feedback" placeholder="How was your service experience?" maxLength={1000}/></label><button>Submit review</button>
    </form>
  </details>;
}

export default function Aftercare({data,run,view}){
  if(view==='Maintenance')return <Maintenance {...{data,run}}/>;
  if(view==='Profile')return <Profile {...{data,run}}/>;
  if(view==='Notifications')return <>
    <button className="quiet my-4" disabled={!data.notifications.some(n=>!n.is_read)} onClick={()=>run(()=>aftercare(data,'read'),'All read')}>Mark all as read</button>
    {!data.notifications.length && <p>No notifications yet.</p>}
    <PageList items={[...data.notifications].sort((a,b)=>b.created_at.localeCompare(a.created_at))}>{n=><article key={n.id} className="panel">
      <p className={n.is_read?'':'font-bold'}>{n.message}</p><small>{stamp(n.created_at)} IST</small>
      {!n.is_read && <button className="quiet" onClick={()=>run(()=>aftercare(data,'read',n),'Marked read')}>Mark read</button>}
    </article>}</PageList>
  </>;
  return <>
    <details className="panel"><summary>How do I change my appointment?</summary><p>Open Bookings and reschedule a pending or confirmed request. Your original slot stays reserved if the move fails.</p></details>
    <details className="panel"><summary>How do I contact my centre?</summary>
      {data.service_centres.map(c=><p key={c.id}>{c.name} · {c.phone?<a href={'tel:'+c.phone}>{c.phone}</a>:'Use the ticket form below'}</p>)}
    </details>
    <form className="panel" onSubmit={e=>{
      e.preventDefault();
      const form=e.currentTarget;
      const message=new FormData(form).get('message').trim();
      run(async()=>{if(!message)throw Error('Enter your question.');await aftercare(data,'support_tickets',{message});form.reset();},'Ticket submitted');
    }}>
      <label>Question or complaint<textarea className="block w-full rounded border p-3" name="message" placeholder="Describe the issue and include your booking ID if available" required maxLength={3000}/></label>
      <button>Submit ticket</button>
    </form>
    <PageList items={data.support_tickets}>{t=><article className="panel" key={t.id}><h2>#{t.id.slice(0,8)} · {t.status}</h2><p>{t.message}</p>{t.reply && <p>Reply · {t.reply}</p>}</article>}</PageList>
  </>;
}
