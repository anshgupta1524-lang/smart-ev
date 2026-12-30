import IndiaModel from './IndiaModel';
import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {Users,CarFront,Store,Wrench,CalendarDays,Coins,CircleAlert} from 'lucide-react';
import {Chart,months,currentMonth,series,day,Status,ref,monthKey} from './BoardCharts';
import {money,totals} from './billing';
import BoardPhoto from './BoardPhoto';
import {adminSave,createManagedRecord,demo,technicianName,availableStaff} from './data';
import {PageList} from './Pager';

const date=v=>v?day(v):'—';
const owner=(data,row)=>data.directory.find(p=>p.id===(row.owner_id||'owner'));
export function Requests({items,data,choose,selected}){
 return <div className="history-table"><table><thead><tr>
  {['#','Customer','Vehicle','Service','Date','Status'].map(x=><th key={x}>{x}</th>)}
 </tr></thead><tbody>{items.map(b=><tr key={b.id} className={selected===b.id?'selected':''}>
  <td>{choose?<button className="quiet" onClick={()=>choose(b.id)}>{ref(b.id)}</button>:<Link to={'/admin/requests?booking='+b.id}>{ref(b.id)}</Link>}</td>
  <td>{owner(data,b)?.full_name||'—'}</td><td>{data.vehicles.find(v=>v.id===b.vehicle_id)?.name}</td><td>{b.service}</td><td>{date(b.appointment)}</td><td><Status status={b.status}/></td>
 </tr>)}</tbody></table>{!items.length && <p>No requests</p>}</div>
}

export function AdminStats({data,report,csv}){
 const [end,setEnd]=useState(currentMonth()),[count,setCount]=useState(6),[unit,setUnit]=useState('');
 const keys=months(end,count);
 const payments=data.payments.filter(x=>x.status==='paid');
 const codes=[...new Set(payments.map(p=>p.currency||'INR'))];
 const code=codes.includes(unit)?unit:codes[0]||data.service_centres[0]?.currency||'INR';
 const customers=data.directory.filter(p=>p.role==='owner');
 const bookings=series(data.service_bookings,keys);
 const paymentsByMonth=series(payments.filter(p=>(p.currency||'INR')===code),keys,'created_at',true);
 const counts=series(customers,keys,'created_at',false,true);
 const registrations=series(data.vehicles,keys);
 const requests=data.service_bookings.filter(b=>monthKey(b.created_at)===end).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 const metrics=[
  ['Users',data.directory.length,Users,'/admin/users'],['Registered Vehicles',data.vehicles.length,CarFront,'/admin/vehicles'],
  ['Service Centres',data.service_centres.length,Store,'/admin/centres'],['Technicians',data.technicians.length,Wrench,'/admin/centres'],
  ['Total Bookings',data.service_bookings.length,CalendarDays,'/admin/requests'],['Collection',totals(data.invoices.filter(i=>i.paid&&i.refund_status!=='refunded')),Coins,'/admin/requests?status=paid'],
  ['Complaints',data.support_tickets.filter(x=>x.status==='open').length,CircleAlert,'/admin/tickets']
 ];
 const tools=<div className="bar board-actions">
  {codes.length>1 && <select value={code} aria-label="Collection currency" onChange={e=>setUnit(e.target.value)}>{codes.map(c=><option key={c}>{c}</option>)}</select>}
  <input type="month" aria-label="Reporting month" value={end} onChange={e=>{if(e.target.value)setEnd(e.target.value)}}/>
  {report && <><select aria-label="Reporting period" value={count} onChange={e=>setCount(Number(e.target.value))}>{[3,6,12].map(n=><option key={n} value={n}>Last {n} Months</option>)}</select>
   <button onClick={()=>csv('monthly-report',[['Month','Bookings','Customers','Vehicles','Collection '+code],...keys.map((k,i)=>[k,bookings[i],counts[i],registrations[i],paymentsByMonth[i]])])}>Export CSV</button></>}
 </div>;
 if(report)return <>{tools}<div className="report-charts">
   <Chart title="Bookings (Monthly)" keys={keys} values={bookings}/>
   <Chart title="Customers (Cumulative)" keys={keys} values={counts} bar/>
   <Chart title="Vehicles (Monthly Registrations)" keys={keys} values={registrations} bar/>
   <Chart title={'Payments / Collection ('+code+')'} keys={keys} values={paymentsByMonth} code={code}/>
 </div></>;
 return <>{tools}<div className="admin-stats">
  <div>{metrics.map(([label,value,Icon,to])=><Link key={label} to={to}><Icon/><b>{value}</b><small>{label}</small></Link>)}</div>
  <BoardPhoto scene="add"/>
 </div>
 <div className="overview-pair"><section className="panel"><div className="bar"><h2>Recent Requests</h2><Link to="/admin/requests">View All →</Link></div>
 <Requests data={data} items={requests.slice(0,5)}/></section>
 <Chart title="Monthly Analytics" keys={keys} values={bookings} second={paymentsByMonth} secondCode={code}/></div></>
}

function CustomerRegistration(){
 const [available,setAvailable]=useState(demo?true:null);
 const [message,setMessage]=useState('');
 const signup=new URL('/signup',window.location.origin).href;
 useEffect(()=>{
  if(demo)return;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),6000);
  fetch(new URL('/functions/v1/invite-customer',import.meta.env.VITE_SUPABASE_URL),{method:'OPTIONS',signal:controller.signal})
   .then(response=>setAvailable(response.ok)).catch(()=>setAvailable(false)).finally(()=>clearTimeout(timer));
  return ()=>{clearTimeout(timer);controller.abort()};
 },[]);
 return <>
  <label>Customer signup link<input readOnly value={signup} onFocus={e=>e.target.select()}/></label>
  <button type="button" className="quiet" onClick={async()=>{
   try{await navigator.clipboard.writeText(signup);setMessage('Link copied.')}
   catch{setMessage('Select and copy the link above.')}
  }}>Copy signup link</button>
  <span role="status">{message}</span>
  {['localhost','127.0.0.1'].includes(location.hostname)&&<small>This link works on this computer only.</small>}
  {available===null?<p role="status">Checking email invitations...</p>:available?<><label>Full name<input required name="name" placeholder="Enter full name" maxLength={100}/></label><label>Email<input type="email" name="email" placeholder="Enter email address" required/></label><label>Phone<input type="tel" required name="phone" placeholder="Enter 10-digit mobile number" pattern="([+]91)?[6-9][0-9]{9}"/></label><button>Send invitation</button></>:<p>Email invitations are unavailable. Customers can sign up with the link above.</p>}
 </>
}

export function Management({data,view,run,submit,UserRow,CentreForm}){
 const [search,setSearch]=useState(''),[editing,edit]=useState(null);
 const users=view==='Users',centres=view==='Centres';
 const list=users?data.directory:centres?data.service_centres:data.vehicles;
 const rows=list.filter(r=>[...Object.values(r),...(!users&&!centres?[owner(data,r)?.full_name,owner(data,r)?.phone]:[])].join(' ').toLowerCase().includes(search.toLowerCase().trim()));
 const available=new Set(centres?availableStaff(data).map(t=>t.id):[]);
 const selected=list.find(r=>r.id===editing);
 const headings=users?['#','Customer Name','Email','Phone','Registered On','Status','Action']:centres?['#','Service Centre','Technicians','Location','Working Hours','Capacity / hr','Service Pricing','Status']:['#','Vehicle No.','Model','Owner','Owner Phone','Registered On','Status'];
 const title=users?'Customer':centres?'Service Centre':'Vehicle';
 function add(e){
  e.preventDefault();
  const values=Object.fromEntries(new FormData(e.currentTarget));
  if(users && !values.email)return;
  run(async()=>{await createManagedRecord(users?'customer':'vehicle',values);edit(null);setSearch('')},users?'Customer invited':'Vehicle added');
 }
 return <>
  <div className="bar board-actions"><input type="search" aria-label={'Search '+view} placeholder={users?'Search by name, email or phone…':centres?'Search centre or location…':'Search vehicle, owner or model…'} value={search} onChange={e=>setSearch(e.target.value)}/>
   <button onClick={()=>edit('new')}>+ Add {title}</button></div>
  {editing && <div className="editor-area"><button className="quiet" onClick={()=>edit(null)}>Close</button>
   {centres?<CentreForm key={editing} c={selected||{}} submit={submit}/>:selected?<UserRow key={editing} p={selected} data={data} submit={submit}/>:<form className="panel" onSubmit={add}>
   <h2>Add {title}</h2>
   {users?<CustomerRegistration/>:<>
   <label>Customer<select name="customer" required><option value="">Select customer</option>{data.directory.filter(x=>x.active&&x.role==='owner').map(x=><option key={x.id} value={x.id}>{x.full_name||x.id} {x.phone}</option>)}</select></label>
   <IndiaModel name="model"/><label>Registration<input name="plate" placeholder="MH12AB1234" required maxLength={24}/></label></>}
   {!users&&<button>Register vehicle</button>}</form>}
  </div>}
  <div className={!users&&!centres?'vehicle-manager':''}>
  <div><PageList items={rows} size={5} key={search} label={view} wrap={body=><div className="history-table"><table><thead><tr>{headings.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{body}</tbody></table></div>}>
  {r=>{
   const customer=owner(data,r);
   const enabled=(users||centres?r:customer)?.active!==false;
   const badge=<Status status={enabled?'Active':users?'Blocked':'Inactive'}/>;
   return <tr key={r.id}><td>{ref(r.id)}</td>{users?<><td><button className="table-link" onClick={()=>edit(r.id)}>{r.full_name||r.id}</button></td><td>{r.email||'—'}</td><td>{r.phone||'—'}</td><td>{date(r.created_at)}</td><td>{badge}</td>
    <td>{r.role==='admin'?'Admin':<button className="quiet" onClick={()=>{
     if(confirm('Change account access?'))run(()=>adminSave(data,'ev_admin_profile',{subject:r.id,display_name:r.full_name||'',mobile:r.phone||'',new_role:r.role,centre:r.centre_id,enabled:!enabled}),'User saved')
    }}>{enabled?'Block':'Activate'}</button>}</td></>:centres?<><td><button className="table-link" onClick={()=>edit(r.id)}>{r.name}</button></td><td>
     {data.technicians.filter(t=>t.centre_id===r.id).map(t=><div key={t.id}>
      <span>{technicianName(t.name,data.role)}</span> <small>({!t.available?'Unavailable':available.has(t.id)?'Available':'Busy'})</small>
     </div>)}
     {!data.technicians.some(t=>t.centre_id===r.id)&&'No technicians'}
    </td><td>{r.address||'—'}</td><td>{r.opens??9}:00 – {r.closes??18}:00</td><td>{r.capacity??1}</td><td>{Object.entries(r.rates||{}).map(([k,v])=><div key={k}>{k} · {money(v,r.currency)}</div>)}</td><td>{badge}</td></>:<>
    <td><Link to={'/admin/requests?vehicle='+r.id}>{r.registration}</Link></td><td>{r.name}</td><td>{customer?.full_name||'—'}</td><td>{customer?.phone||'—'}</td><td>{date(r.created_at)}</td><td>{badge}</td></>}</tr>
  }}</PageList><p className="record-count">{rows.length} records</p></div>
  {!users&&!centres && <BoardPhoto scene="reset"/>}</div>
 </>
}
