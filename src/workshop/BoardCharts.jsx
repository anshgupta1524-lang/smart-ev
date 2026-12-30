import {money} from './billing';
export const day=stamp=>new Date(stamp).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
export const ref=id=>id.slice(0,8).toUpperCase();
export function Status({status}){
 const tone=/cancel|blocked|inactive|reject|disabled/i.test(status)?'inactive':/pending|awaiting|assigned/i.test(status)?'pending':'';
 return <span className={'pill '+tone}>{status}</span>
}
export const monthKey=t=>Number.isFinite(Date.parse(t))?new Date(Date.parse(t)+19800000).toISOString().slice(0,7):'';
export const currentMonth=()=>monthKey(new Date().toISOString());
export function months(end,n){
 const [year,m]=end.split('-').map(Number);
 return Array.from({length:n},(_,i)=>new Date(Date.UTC(year,m-n+i,1)).toISOString().slice(0,7));
}
export function series(rows,keys,date='created_at',amount=false,cumulative=false){
 return keys.map(key=>rows.reduce((sum,row)=>{
  const k=monthKey(row[date]);
  return k && (cumulative?k<=key:k===key)?sum+(amount?Number(row.amount):1):sum;
 },0));
}
export function Chart({title,keys,values,code,bar=false,second,secondCode}){
 const format=n=>code?money(n,code):n;
 const peak=Math.max(...values,1);
 const dx=300/keys.length;
 const points=arr=>arr.map((n,i)=>[38+dx*(i+.5),115-98*n/Math.max(1,...arr)]);
 const label=i=>new Date(keys[i]+'-01T00:00Z').toLocaleString('en',{month:'short',timeZone:'UTC'});
 return <section className="chart-card">
  <h3>{title}</h3>
  {second && <small>Bookings · Collection ({secondCode})</small>}
  <svg viewBox="0 0 345 140" role="img" aria-label={keys.map((k,i)=>k+' '+format(values[i])+(second?' / '+money(second[i],secondCode):'')).join(', ')}>
   {[0,.25,.5,.75,1].map(f=><g key={f}><path d={'M40 '+(115-f*98)+'h300'} stroke="#e4e9ee"/><text x="37" y={118-f*98} textAnchor="end">{new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(peak*f)}</text></g>)}
   {!bar && <><polygon points={points(values)[0][0]+',115 '+points(values).join(' ')+' '+points(values).at(-1)[0]+',115'} fill="#00811a15"/>
    <polyline points={points(values).join(' ')} stroke="#01801a" strokeWidth="2" fill="none"/></>}
   {second && <polyline points={points(second).join(' ')} stroke="#0b233a" strokeWidth="2" fill="none"/>}
   {points(values).map(([x,y],i)=><g key={x}>
    <title>{keys[i]} · {format(values[i])}{second?' / '+money(second[i],secondCode):''}</title>
    {bar?<rect x={x-dx*.28} y={y} width={dx*.56} height={115-y} rx="2" fill="#057d18"/>:<circle cx={x} cy={y} r="3" stroke="#067719" strokeWidth="2" fill="white"/>}
    {second && <circle cx={x} cy={points(second)[i][1]} r="3" stroke="#102535" strokeWidth="2" fill="white"/>}
    <text x={x} y="132" textAnchor="middle">{label(i)}</text>
   </g>)}
  </svg>
 </section>
}
