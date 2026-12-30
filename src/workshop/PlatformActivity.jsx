import {Link} from 'react-router-dom';

export default function PlatformActivity({jobs}){
 const now=new Date(Date.now()+19800000);
 const months=Array.from({length:6},(_,i)=>{
  const date=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-5+i,1));
  return {key:date.toISOString().slice(0,7),label:date.toLocaleString('en',{month:'short',timeZone:'UTC'}),count:0};
 });
 for(const b of jobs){
  const ms=Date.parse(b.created_at);
  if(!Number.isFinite(ms))continue;
  const month=months.find(m=>m.key===new Date(ms+19800000).toISOString().slice(0,7));
  if(month)month.count++;
 }
 const peak=Math.max(1,...months.map(m=>m.count));
 const points=months.map((m,i)=>[10+i*60,92-80*m.count/peak]);
 return <div className="pair">
  <section className="panel">
   <div className="bar"><h2>Service requests</h2><Link to="/admin/requests">View all</Link></div>
   {jobs.slice(0,4).map(b=><div className="bar" key={b.id}>
    <span>#{b.id.slice(0,8)}</span><span>{b.service}</span><strong>{b.status}</strong>
   </div>)}
   {!jobs.length && <p>No requests yet.</p>}
  </section>
  <section className="panel">
   <h2>Platform analytics</h2><p>Bookings received over the last six months</p>
   <svg aria-hidden="true" viewBox="0 0 320 100" className="w-full">
    <polygon points={'10,96 '+points.join(' ')+' 310,96'} fill="#16a56320"/>
    <polyline points={points.join(' ')} stroke="#15955c" strokeWidth="2" fill="none"/>
    {points.map(([x,y])=><circle key={x} cx={x} cy={y} r="4" fill="#15955c"/>)}
   </svg>
   <div className="flex justify-between text-xs">{months.map(m=><span key={m.key}>{m.label} {m.count}</span>)}</div>
  </section>
 </div>
}
