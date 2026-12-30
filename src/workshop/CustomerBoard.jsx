import {Link} from 'react-router-dom';
import {useState} from 'react';
import {CalendarDays,CircleCheck,Star,CarFront,BriefcaseBusiness,ArrowRight} from 'lucide-react';
import {Chart,months,currentMonth,series,day,Status} from './BoardCharts';
import BoardPhoto from './BoardPhoto';
import {totals} from './billing';
import ownerSummary from './OwnerSummary';

export default function CustomerBoard({data,scoped,vehicle,setVehicle,active,ratings,average,history,completed,invoices,open}){
 const {alerts,visits,activity}=ownerSummary({data,vehicle,scoped,active});
 const [currency,setCurrency]=useState('');
 const codes=[...new Set(invoices.map(i=>i.currency||'INR'))];
 const code=codes.includes(currency)?currency:codes[0];
 const keys=months(currentMonth(),6);
 const bills=invoices.filter(i=>(i.currency||'INR')===code).map(i=>({...i,at:completed.get(i.booking_id)||i.created_at}));
 const next=visits[0],recent=history[0];
 return <>
 <div className="customer-board">
  <section className="board-hero"><BoardPhoto scene="hero"/>
   <div><h2>Your EV,<br/>Our Smart Service</h2>
   <p>Book service, track progress and keep your EV in top condition.</p>
   <Link className="primary-link" to={'/book-service'+(vehicle?'?vehicle='+vehicle:'')}>Book Service <ArrowRight size={17}/></Link></div>
  </section>
  <div className="board-stats">
   <button onClick={()=>open('Bookings',vehicle,'open')}><CalendarDays/>Active Bookings<b>{active.length}</b>{active[0] && <Status status={active[0].status}/>}</button>
   <button onClick={()=>open('Service history')}><CircleCheck/>Completed Services<b>{history.length}</b></button>
   <button onClick={()=>open('Service history')}><Star/>Service Rating<b>{average} / 5</b><small>{ratings.length} reviews</small></button>
  </div>
  <div className="board-tools">
   <section><h3><CarFront/>Select Vehicle</h3><select aria-label="Dashboard vehicle" value={vehicle} onChange={e=>setVehicle(e.target.value)}>
    <option value="">All vehicles</option>{data.vehicles.map(v=><option key={v.id} value={v.id}>{v.name} ({v.registration})</option>)}
   </select></section>
   <section><h3><BriefcaseBusiness/>Recent Service</h3>{recent?<Link to={'/history?vehicle='+recent.vehicle_id}>{recent.service}<br/>{day(completed.get(recent.id))}</Link>:<p>No completed services</p>}</section>
   <section><h3><CalendarDays/>Maintenance Alerts</h3>{alerts.length?alerts.map((a,i)=><Link key={i} to="/maintenance">{a}</Link>):<Link to="/maintenance">View reminders</Link>}</section>
  </div>
  <div className="spending">{codes.length>1 && <select aria-label="Currency" value={code} onChange={e=>setCurrency(e.target.value)}>{codes.map(c=><option key={c}>{c}</option>)}</select>}
   <Chart title={'Expenditure (Last 6 Months)'+(code?' · '+code:'')} keys={keys} values={series(bills,keys,'at',true)} code={code} bar/>
  </div>
 </div>
 <div className="board-extras">
  <article><h3>Upcoming service</h3>{next?<Link to={'/tracking?vehicle='+next.vehicle_id}>{next.service} · {day(next.appointment)}</Link>:<p>No upcoming visits.</p>}</article>
  <button onClick={()=>open('Bookings',vehicle,'billed')}>Total invoiced <b>{totals(invoices)}</b></button>
  <button onClick={()=>open('Bookings',vehicle,'unpaid')}>Unpaid balance <b>{totals(invoices.filter(i=>!i.paid))}</b></button>
 </div>
 {activity.length>0 && <details className="panel"><summary>Recent activity</summary>{activity.slice(0,5).map((a,i)=><p key={i}>{day(a.time)} · {a.text}</p>)}</details>}
 </>
}
