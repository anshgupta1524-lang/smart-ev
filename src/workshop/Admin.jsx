import {AdminStats,Management} from './AdminBoards';
import {PageList} from './Pager';
import {totals} from './billing';
import {useState} from 'react';
import {Link} from 'react-router-dom';
import {adminSave} from './data';
import {SERVICE_TYPES} from '@/components/ev/presentation';

const stamp=t=>new Date(t).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST';
function csv(name,rows){
  const cell=value=>{
    let s=String(value??'');
    if(/^\s*[=+@-]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  const blob=new Blob(['\uFEFF',rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function Summary({data,report}){
  if(!report)return <AdminStats data={data}/>;
  const now=Date.now();
  const metrics=[
    ['Users',data.directory,'/admin/users'],['Vehicles',data.vehicles],['Centres',data.service_centres,'/admin/centres'],
    ['Technicians',data.technicians],['Bookings',data.service_bookings,'/admin/requests'],
    ['Payments',data.payments.filter(p=>p.status==='paid'),'/admin/requests?status=paid']
  ];
  const values=metrics.map(([label,rows,path])=>{
    const amount=list=>label==='Payments'?totals(list):list.length;
    const period=index=>amount(rows.filter(r=>{
      const age=(now-Date.parse(r.created_at))/86400000;
      return age>=index*30 && age<(index+1)*30;
    }));
    return {label,path,total:amount(rows),recent:period(0),prior:period(1)};
  });
  const received=data.invoices.filter(i=>i.paid && i.refund_status!=='refunded');
  return <>
    <AdminStats data={data} report csv={csv}/>
    <section className="panel">
      <div className="bar"><h2>Operations · {totals(received)} collected</h2>
        <Link to="/admin/tickets">{data.support_tickets.filter(x=>x.status==='open').length} open complaints</Link>
      </div>
      {report ? <div className="overflow-x-auto" role="region" aria-label="Operations comparison" tabIndex={0}>
        <table className="w-full text-right text-sm">
          <caption className="sr-only">Operations by period</caption>
          <thead><tr><th scope="col" className="text-left">Metric</th><th scope="col">Total</th><th scope="col">Last 30 days</th><th scope="col">Prior 30 days</th></tr></thead>
          <tbody>{values.map(v=><tr className="border-t" key={v.label}>
            <th scope="row" className="text-left py-3">{v.path?<Link to={v.path}>{v.label}</Link>:v.label}</th>
            <td>{v.total}</td><td>{v.recent}</td><td>{v.prior}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {values.map(v=><div className="rounded-lg border p-4" key={v.label}>
          {v.path?<Link to={v.path}>{v.label}</Link>:v.label}
          <strong className="block text-2xl">{v.total}</strong>
          <small>Last 30 days · {v.recent} / prior 30 · {v.prior}</small>
        </div>)}
      </div>}
      <small>Periods include dated records only. Payments reflect recorded transactions. Collected totals include older paid invoices.</small>
      {!report && <Link to="/admin/reports">Download reports</Link>}
    </section>
    {report && <div className="bar"> 
      <button onClick={()=>csv('operations',[['Metric','Total','Last 30 days','Previous 30 days'],...values.map(v=>[v.label,v.total,v.recent,v.prior])])}>Export summary</button>
      <button onClick={()=>csv('bookings',[['Reference','Centre','Appointment IST','Service','Status','Invoice','Currency','Paid','Refund status'],...data.service_bookings.map(b=>{
        const i=data.invoices.find(x=>x.booking_id===b.id);
        return [b.id,data.service_centres.find(x=>x.id===b.centre_id)?.name,new Date(b.appointment).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),b.service,b.status,i?.amount,i?.currency||b.currency||'INR',i?.paid,i?.refund_status];
      })])}>Export bookings</button>
    </div>}
    <section className="panel"><h2>Recent activity</h2>
      {data.audit_logs.slice(0,4).map(a=><p key={a.id}>{stamp(a.created_at)} · {describe(a.action)}</p>)}
      {!data.audit_logs.length && <p>No administrative changes yet.</p>}
      <Link to="/admin/audit">View audit log</Link>
    </section>
  </>;
}
function describe(action){
  if(action.startsWith('{')){
    try{
      const x=JSON.parse(action);
      if(x.event==='access')return 'Account access · '+x.from.join(' / ')+' → '+x.to.join(' / ');
    }catch{/* Older entries may contain unstructured descriptions. */}
  }
  return action.replace(/^ev_admin_/,'').replaceAll('_',' ');
}
function UserRow({p,data,submit}){
  const [role,setRole]=useState(p.role);
  const [enabled,setEnabled]=useState(p.active);
  return <details open className="panel">
    <summary>{p.full_name||p.id} · {p.role} · {p.active?'Active':'Blocked'}</summary>
    <small>{p.id}</small>
    {p.role==='admin'?<p>Administrator access is managed outside this portal.</p>:
      <form className="grid gap-3" onSubmit={submit('ev_admin_profile',v=>({
        subject:p.id,display_name:v.name.trim(),mobile:v.phone.trim(),new_role:role,centre:role==='centre'?v.centre:null,enabled
      }),'User saved',role!==p.role||enabled!==p.active?'Change this user’s access?':null)}>
        <div className="pair">
          <label>Full name<input name="name" placeholder="Enter full name" maxLength={100} defaultValue={p.full_name??''}/></label>
          <label>Phone<input name="phone" placeholder="Enter 10-digit mobile number" pattern="([+]91)?[6-9][0-9]{9}" defaultValue={p.phone??''}/></label>
          <label>Role<select value={role} onChange={e=>setRole(e.target.value)}><option value="owner">Owner</option><option value="centre">Centre manager</option></select></label>
          {role==='centre' && <label>Assigned centre<select name="centre" required defaultValue={p.centre_id||''}>
            <option value="">Choose centre</option>{data.service_centres.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>}
        </div>
        <label><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/> Account enabled</label>
        <button>Save user</button>
      </form>}
  </details>;
}
function CentreForm({c,submit}){
  return <details open className="panel">
    <summary>{c.id?c.name+' · '+(c.active===false?'Disabled':'Active'):'Add service centre'}</summary>
    <form className="grid gap-3" onSubmit={submit('ev_admin_centre',v=>{
      const prices={};
      SERVICE_TYPES.forEach(k=>{if(v[k]!=='')prices[k]=Number(v[k]);});
      if(!v.title.trim()||Number(v.opens)>=Number(v.closes))throw Error('Check name and opening hours.');
      return {subject:c.id??null,currency:v.currency,title:v.title.trim(),street:v.street.trim(),mobile:v.mobile.trim(),enabled:!!v.active,
        opening:Number(v.opens),closing:Number(v.closes),bays:Number(v.bays),prices};
    },'Centre saved')}>
      <label>Centre name<input required name="title" placeholder="Enter service centre name" defaultValue={c.name} maxLength={100}/></label>
      <label>Address<input name="street" placeholder="Street, city and PIN code" defaultValue={c.address??''} maxLength={500}/></label>
      <label>Phone<input name="mobile" placeholder="Enter 10-digit mobile number" defaultValue={c.phone??''} pattern="([+]91[ ]?)?[6-9][0-9]{9}"/></label>
      <div className="pair">
        <label>Opens · IST<input name="opens" placeholder="e.g. 9" type="number" min="0" max="23" required defaultValue={c.opens??9}/></label>
        <label>Closes · IST<input name="closes" placeholder="e.g. 18" type="number" min="1" max="24" required defaultValue={c.closes??18}/></label>
      </div>
      <label>Bookings per hour<input name="bays" placeholder="e.g. 3" type="number" min="1" max="50" required defaultValue={c.capacity??1}/></label>
      <label><input name="active" type="checkbox" defaultChecked={c.active!==false}/> Accept appointments</label>
      {!c.id && <input type="hidden" name="currency" value="INR"/>}
      <h2>Starting prices {c.id && (c.currency||'INR')}</h2>
      <div className="pair">{SERVICE_TYPES.map(s=><label key={s}>{s}<input name={s} placeholder="Starting price" type="number" min="0" max="99999999" step="0.01" defaultValue={c.rates?.[s]??''}/></label>)}</div>
      <button>{c.id?'Save centre':'Create centre'}</button>
    </form>
  </details>;
}
export default function Admin({data,run,view}){
  const [search,setSearch]=useState('');
  function submit(operation,parameters,message,question){
    return e=>{
      e.preventDefault();
      if(question&&!confirm(question))return;
      const form=e.currentTarget;
      const values=Object.fromEntries(new FormData(form));
      run(async()=>{
        await adminSave(data,operation,parameters(values));
        if(operation==='ev_admin_centre'&&!parameters(values).subject)form.reset();
      },message);
    };
  }
  if(view==='Overview'||view==='Reports')return <Summary data={data} report={view==='Reports'}/>;
  if(['Users','Centres','Vehicle Management'].includes(view))return <Management {...{data,run,submit,view,UserRow,CentreForm}}/>;
  if(view==='System settings')return <form className="panel" onSubmit={submit('ev_admin_settings',v=>({accepting:!!v.open,message:v.message.trim()}),'Settings saved')}>
    <h2>Appointment requests</h2>
    <label><input name="open" type="checkbox" defaultChecked={data.settings.booking_open}/> Allow new bookings</label>
    <p>Existing appointments stay accessible while new requests are paused.</p>
    <label>Portal announcement<input name="message" placeholder="Enter a notice for customers" maxLength={300} defaultValue={data.settings.announcement}/></label>
    <button>Save settings</button>
  </form>;
  const rows=({'Vehicle Management':data.vehicles,Users:data.directory,Centres:data.service_centres,Complaints:data.support_tickets,'Audit log':data.audit_logs})[view]??[];
  const filtered=rows.filter(x=>Object.values(x).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return <>
    <div className="bar my-5"><input type="search" aria-label={'Search '+view} placeholder={'Search '+view.toLowerCase()} value={search} onChange={e=>setSearch(e.target.value)}/><span>{filtered.length} records</span></div>
    {!filtered.length && <p>No matching records.</p>}
    <PageList key={search} items={filtered} label={view}>{row=>{
      if(view==='Complaints')return <section className="panel" key={row.id}>
        <h2>{row.status} · {data.directory.find(p=>p.id===row.owner_id)?.full_name||row.owner_id}</h2>
        <p>{row.message}</p>
        {row.status==='open'?<form className="grid gap-2" onSubmit={submit('ev_reply',v=>({ticket:row.id,answer:v.answer.trim()}),'Complaint resolved')}>
          <label>Reply<input required name="answer" placeholder="Explain how the issue was resolved" maxLength={3000}/></label><button>Resolve complaint</button>
        </form>:<p>{row.reply}</p>}
      </section>;
      return <section className="panel" key={row.id}>
        <strong>{describe(row.action)}</strong><p>{stamp(row.created_at)}</p>
        <small>Actor · {row.actor_id}</small><small>Record · {row.subject_id}</small>
      </section>;
    }}</PageList>
  </>;
}
