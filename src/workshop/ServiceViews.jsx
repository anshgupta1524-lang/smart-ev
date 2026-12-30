import {Requests} from './AdminBoards';
import CustomerBoard from './CustomerBoard';
import {Status,ref} from './BoardCharts';
import {money} from './billing';
import { PageList } from './Pager';
import { CalendarDays, CircleCheck, Receipt, Wallet, Inbox, ChevronRight } from 'lucide-react';
import {totals} from './billing';
import Aftercare from './Aftercare';
import { Centre } from './Centre';
import Fleet from './Fleet';

import { lazy, Suspense, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { pages } from './routes';

const Admin=lazy(()=>import('./Admin'));
const Charts=lazy(()=>import('./OverviewCharts'));
const finished = new Set(['Completed', 'Rejected', 'Cancelled']);


export default function ServiceViews({ data, jobs, forms, children, run }) {
  const {pathname,search}=useLocation();
  const navigate=useNavigate();
  const view=pathname==='/admin/requests'?'Bookings':pages.find(p=>p.to===pathname)?.label ?? 'Overview';
  const params=new URLSearchParams(search);
  const vehicle=params.get('vehicle') || '';
  const [detail,setDetail]=useState(null);
  const [query, setQuery] = useState('');
  const status=params.get('status') || '';
  const setVehicle=id=>open(view,id,status);
  const setStatus=value=>open(view,vehicle,value);
  const cars = new Map(data.vehicles.map(v => [v.id, v]));
  const centres = new Map(data.service_centres.map(c => [c.id, c.name]));
  const bills = new Map(data.invoices.map(i => [i.booking_id, i]));
  const completed = new Map(data.service_records.map(r => [r.booking_id, r.completed_at]));
  const scoped = jobs.filter(b => !vehicle || b.vehicle_id === vehicle);
  const bookingIds=new Set(scoped.map(b=>b.id));
  const ratings=data.reviews.filter(r=>bookingIds.has(r.booking_id));
  const average=ratings.length?(ratings.reduce((sum,r)=>sum+Number(r.rating),0)/ratings.length).toFixed(1):'--';
  const invoices = scoped.map(b => bills.get(b.id)).filter(Boolean);
  const active = scoped.filter(b => !finished.has(b.status));
  const history = scoped.filter(b => completed.has(b.id))
    .sort((a,b) => Date.parse(completed.get(b.id)) - Date.parse(completed.get(a.id)));
  const rows = view === 'Service history' ? history :
    view === 'Invoices' ? scoped.filter(b => bills.has(b.id)) : scoped;
  const visible = rows.filter(b => {
    const v = cars.get(b.vehicle_id);
    const text = [data.directory?.find(p=>p.id===b.owner_id)?.full_name,b.id, v?.name, v?.registration, b.technician, centres.get(b.centre_id), b.service].join(' ');
    const matches = status==='open' ? !finished.has(b.status) :
      status==='unpaid' ? bills.get(b.id)?.paid===false : !status || b.status===status;
    return (!params.get("booking")||params.get("booking")===b.id) && matches && text.toLowerCase().includes(query.trim().replace(/^#/,'').toLowerCase());
  });
  const current=visible.find(b=>b.id===detail)||visible[0];
  function open(next,id=vehicle,filter=''){
    const params=new URLSearchParams();
    if(id)params.set('vehicle',id);
    if(filter)params.set('status',filter);
    navigate({pathname:data.role==='admin'&&next==='Bookings'?'/admin/requests':pages.find(p=>p.label===next).to,search:params.toString()});
  }
  if(view==='Overview' && data.role==='owner')return <CustomerBoard {...{data,scoped,vehicle,setVehicle,active,ratings,average,history,completed,invoices,open}}/>;
  if(['Maintenance','Profile','Notifications','Support'].includes(view))return <Aftercare {...{data,run,view}}/>;
  if(data.role==='admin' && (view==='Overview'||(pathname.startsWith('/admin/') && view!=='Bookings')))return <Suspense fallback={<p>Loading administration...</p>}><Admin {...{data,run,view}}/></Suspense>;
  if(['Team','Centre settings'].includes(view))return <Centre {...{data,run,view}}/>;
  return <>
    {view==='Overview' && data.role==='centre' && <Centre {...{data,run,view}}/>}
    {view==='Overview' && <section className="service-metrics" aria-label="Service summary">
      {[
        ['Open bookings',active.length,'Bookings',CalendarDays],
        ['Completed',history.length,'Service history',CircleCheck],
        ['Total invoiced',totals(invoices),'Invoices',Receipt],
        ['Unpaid balance',totals(invoices.filter(i=>!i.paid)),'Invoices',Wallet]
      ].map(([label,value,target,Icon])=>{return <button key={label} type="button" onClick={()=>{
        open(target,vehicle,label==='Open bookings'?'open':label==='Unpaid balance'?'unpaid':'');
      }}>
        <Icon aria-hidden="true" size={18}/>{label}<strong>{value}<ChevronRight aria-hidden="true" size={18}/></strong>
      </button>})}
    </section>}
    {view==='Overview' && !scoped.length && <section className="panel"><h2>Maintenance expenditure</h2><p>Your service mix and costs will appear here once you have bookings and invoices.</p></section>}
    {view==='Overview' && scoped.length>0 && <Suspense fallback={<p>Loading charts...</p>}><Charts bookings={scoped} invoices={invoices} completed={completed}/></Suspense>}
    {view==='Vehicles' && <Fleet data={data} jobs={jobs} run={run} open={open}/>}
    {forms}
    {view!=='Vehicles' && view!=='Book a service' && <>
      <div className="bar">
        <h2>{view==='Overview'?'Bookings':view} ({visible.length})</h2>
        {view!=='Overview' && <>
          <select aria-label="Filter by vehicle" value={vehicle} onChange={e=>setVehicle(e.target.value)}>
            <option value="">All vehicles</option>
            {data.vehicles.map(v=><option key={v.id} value={v.id}>{v.registration} · {v.name}</option>)}
          </select>
          {view==='Bookings' && <select aria-label="Booking status" value={status} onChange={e=>setStatus(e.target.value)}>
            <option value="">All statuses</option><option value="open">Open bookings</option>
            {[...new Set(jobs.map(b=>b.status))].map(s=><option key={s}>{s}</option>)}
          </select>}
          {view==='Invoices' && <select aria-label="Payment status" value={status} onChange={e=>setStatus(e.target.value)}>
            <option value="">All invoices</option><option value="unpaid">Unpaid</option>
          </select>}
          <input type="search" aria-label="Search service records" placeholder="Registration, reference, centre…" value={query} onChange={e=>setQuery(e.target.value)}/>
        </>}
      </div>
      {!visible.length && <div className="panel no-results"><Inbox aria-hidden="true"/>{view==='Overview'?'No bookings yet.':'No matching records.'}</div>}
      {view==='Bookings' && data.role==='admin' && current ? <div className="request-board">
       <div><PageList key={search+query} label="Requests" onPage={b=>setDetail(b.id)} items={visible} size={5} wrap={items=><Requests data={data} items={items} selected={current.id} choose={setDetail}/>}>{item=>item}</PageList></div>
       <div>{children(current)}</div>
      </div> : view==='Service history' && visible.length ? <>
        <PageList key={search+query} items={visible} label={view} wrap={rows=>
          <div className="history-table" role="region" aria-label="Service history table" tabIndex={0}>
            <table><thead><tr>{['Booking ID','Vehicle','Service Type','Service Date','Amount','Status','Invoice','Feedback'].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead>
            <tbody>{rows}</tbody></table>
          </div>}>
          {b=><tr key={b.id}><td>{ref(b.id)}</td><td>{cars.get(b.vehicle_id)?.name}</td><td>{b.service}</td>
            <td>{new Date(completed.get(b.id)).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</td>
            <td>{bills.has(b.id)?money(bills.get(b.id).amount,bills.get(b.id).currency):'--'}</td><td><Status status={b.status}/></td>
            <td><button className="quiet" disabled={!bills.has(b.id)} onClick={()=>navigate('/invoices?booking='+b.id)}>Invoice</button></td><td><button className="quiet" aria-expanded={detail===b.id} onClick={()=>setDetail(detail===b.id?null:b.id)}>{detail===b.id?'Close':data.role==='owner'?'Feedback':'View'}</button></td></tr>}
        </PageList>
        {visible.filter(b=>b.id===detail).map(children)}
      </> : <PageList key={search+query} items={visible} label={view}>{children}</PageList>}
    </>}
  </>;
}
