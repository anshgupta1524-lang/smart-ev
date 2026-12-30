import {totals,money as formatMoney} from './billing';
import {useState} from 'react';
import {Link} from 'react-router-dom';
import {SERVICE_TYPES} from '@/components/ev/presentation';
import {manage,availableStaff,partsCost} from './data';

const day=t=>new Date(Date.parse(t)+19800000).toISOString().slice(0,10);
const time=t=>new Date(t).toLocaleTimeString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'});
const closed=['Cancelled','Rejected','Completed'];
export function Centre({data,run,view}){
  const [date,setDate]=useState(()=>day(new Date().toISOString()));
  const centre=data.service_centres.find(c=>c.id===data.centre_id);
  if(!centre)return <p role="alert">No service centre linked to this account.</p>;
  const free=availableStaff(data);
  if(view==='Team')return <>
    <form className="panel" onSubmit={e=>{
      e.preventDefault();
      const form=e.currentTarget,name=form.elements.namedItem('name').value.trim();
      run(async()=>{if(!name)throw Error('Enter a name.');await manage(data,'add',null,{name});form.reset();},'Technician added');
    }}>
      <h2>{centre.name} · {free.length} available</h2>
      <label>Technician name<input required name="name" placeholder="Enter technician name" maxLength={100}/></label>
      <button>Add technician</button>
    </form>
    {data.technicians.map(t=><form key={t.id+t.name} className="panel" onSubmit={e=>{
      e.preventDefault();
      const name=new FormData(e.currentTarget).get('name').trim();
      run(async()=>{if(!name)throw Error('Enter a name.');await manage(data,'edit',t.id,{name});},'Name updated');
    }}>
      <div className="bar">
        <label>Technician<input name="name" placeholder="Enter technician name" defaultValue={t.name} required maxLength={100}/></label>
        <button className="quiet">Save name</button>
        <strong>{!t.available?'Off duty':free.includes(t)?'Available':'Assigned'}</strong>
        <button type="button" onClick={()=>run(()=>manage(data,'edit',t.id,{available:!t.available}),'Availability updated')}>{t.available?'Set off duty':'Set available'}</button>
      </div>
    </form>)}
  </>;
  if(view==='Centre settings')return <form className="panel" key={centre.id} onSubmit={e=>{
    e.preventDefault();
    const v=new FormData(e.currentTarget);
    run(async()=>{
      const values={name:v.get('name').trim(),phone:v.get('phone').trim()||null,address:v.get('address').trim()||null,
        opens:Number(v.get('opens')),closes:Number(v.get('closes')),capacity:Number(v.get('capacity')),rates:{}};
      if(!values.name || values.opens>=values.closes)throw Error('Check centre name and opening hours.');
      SERVICE_TYPES.forEach(s=>{if(v.get(s)!=='')values.rates[s]=Number(v.get(s));});
      await manage(data,'settings',centre.id,values);
    },'Centre settings saved');
  }}>
    <label>Centre name<input required name="name" placeholder="Enter service centre name" defaultValue={centre.name} maxLength={100}/></label>
    <label>Address<input name="address" placeholder="Street, city and PIN code" defaultValue={centre.address??''} maxLength={500}/></label>
    <label>Phone<input name="phone" placeholder="Enter centre phone number" pattern="[+]?[0-9]{7,15}" defaultValue={centre.phone??''}/></label>
    <div className="pair">
      <label>Opening hour · IST<input name="opens" placeholder="e.g. 9" required type="number" min="0" max="23" defaultValue={centre.opens??9}/></label>
      <label>Closing hour · IST<input name="closes" placeholder="e.g. 18" required type="number" min="1" max="24" defaultValue={centre.closes??18}/></label>
    </div>
    <label>Bookings per hour<input name="capacity" placeholder="e.g. 3" required type="number" min="1" max="50" defaultValue={centre.capacity??1}/></label>
    <h2>Starting prices - {centre.currency||'INR'}</h2>
    <div className="pair">{SERVICE_TYPES.map(s=><label key={s}>{s}<input name={s} placeholder="Starting price" type="number" min="0" step="0.01" max="99999999" defaultValue={centre.rates?.[s]??''}/></label>)}</div>
    <button>Save centre</button>
  </form>;
  const jobs=data.service_bookings;
  const visits=jobs.filter(b=>day(b.appointment)===date && !['Cancelled','Rejected'].includes(b.status)).sort((a,b)=>Date.parse(a.appointment)-Date.parse(b.appointment));
  const revenue=data.invoices.filter(i=>i.paid && i.refund_status!=='refunded');
  return <>
    <section className="panel">
      <div className="bar"><h2>{centre.name}</h2><Link to="/team">{free.length} technicians available</Link><Link to="/centre-settings">Edit hours and pricing</Link></div>
      <div className="bar">
        <Link to="/tracking?status=Pending+Approval">{jobs.filter(b=>b.status==='Pending Approval').length} pending</Link>
        <span>{jobs.filter(b=>!closed.includes(b.status)&&!['Pending Approval','Confirmed'].includes(b.status)).length} in service</span>
        <strong>{totals(revenue)} collected</strong>
      </div>
      <div className="bar"><h2>Appointments ({visits.length})</h2><label>Schedule · IST<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div>
      {!visits.length && <p>No appointments on this date.</p>}
      {visits.map(b=><Link key={b.id} to={'/tracking?vehicle='+b.vehicle_id}>{time(b.appointment)} · {data.vehicles.find(v=>v.id===b.vehicle_id)?.registration} · {b.service} · {b.status}</Link>)}
    </section>
    <section className="panel"><h2>Customer reviews</h2>
      {!data.reviews.length && <p>No reviews yet.</p>}
      {data.reviews.map(r=><p key={r.booking_id}>{r.rating}/5 · {r.feedback}</p>)}
    </section>
  </>;
}

export function Parts({initial,code='INR'}){
  const money=n=>formatMoney(n,code);
  const [items,setItems]=useState(initial??[]);
  function edit(index,key,value){
    setItems(items.map((x,i)=>i===index?{...x,[key]:key==='description'?value:Number(value)}:x));
  }
  return <div className="grid w-full gap-3">
    <input type="hidden" name="parts" value={JSON.stringify(items)}/>
    {items.map((item,i)=><div className="bar" key={i}>
      <label>Part<input required maxLength={200} placeholder="e.g. Brake pads" value={item.description} onChange={e=>edit(i,'description',e.target.value)}/></label>
      <label>Quantity<input type="number" min="1" max="100000" required placeholder="Qty" value={item.quantity||''} onChange={e=>edit(i,'quantity',e.target.value)}/></label>
      <label>Unit price ({code})<input type="number" required min="0" max="99999999" step="0.01" placeholder="Price per part" value={item.unit_price??''} onChange={e=>edit(i,'unit_price',e.target.value)}/></label>
      <button className="quiet" type="button" onClick={()=>setItems(items.filter((_,j)=>i!==j))}>Remove part</button>
    </div>)}
    <div className="bar"><button className="quiet" type="button" disabled={items.length>=30} onClick={()=>setItems([...items,{description:'',quantity:1,unit_price:null}])}>Add spare part</button>
    <span>Parts · {money(partsCost(items)/100)} included in estimate</span></div>
  </div>;
}

export function JobDetails({data,b,invoice,run}){
  const money=(n,currency=b.currency)=>formatMoney(n,currency);
  const contact=data.contacts?.find(x=>x.booking_id===b.id);
  const report=data.inspection_reports.find(x=>x.booking_id===b.id);
  const items=invoice?data.invoice_items.filter(x=>x.booking_id===b.id):report?.parts??[];
  return <>
    {contact && <p>Customer · {contact.customer||'Name unavailable'} {contact.phone && <a href={'tel:'+contact.phone}>{contact.phone}</a>}</p>}
    {report && <p>Inspection · {report.findings}</p>}
    {invoice && <p><strong>{invoice.refund_status==='refunded'?'Refund receipt':invoice.paid?'Payment receipt':'Invoice'} - EV-{invoice.invoice_no??b.id}</strong></p>}
    {items.map((x,i)=><div className="bar" key={i}><span>{x.description} · {x.quantity} × {money(x.unit_price,invoice?.currency??b.currency)}</span><strong>{money(x.quantity*x.unit_price,invoice?.currency??b.currency)}</strong></div>)}
    {invoice && <>
      <p>Discount - {money(invoice.discount||0,invoice?.currency??b.currency)} - {invoice.currency==='INR'?'GST':'Tax'} ({invoice.tax_rate||0}%) - {money(invoice.tax_amount||0,invoice?.currency??b.currency)}</p>
      {data.payments?.filter(x=>x.booking_id===b.id).map((x,i)=><p key={x.id||i}>{new Date(x.created_at).toLocaleDateString('en-IN')} - {x.status} - {money(x.amount,x.currency??invoice.currency)}</p>)}
    </>}
    {invoice && !invoice.paid && data.role==='centre' && <button className="quiet" onClick={()=>{
      if(confirm('Record full payment of '+money(invoice.amount,invoice?.currency??b.currency)+'?'))run(()=>manage(data,'pay',b.id),'Payment recorded');
    }}>Record payment</button>}
  </>;
}
