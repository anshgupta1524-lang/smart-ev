const day = ms=>new Date(ms+19800000).toISOString().slice(0,10);
const when = value=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
export default function ownerSummary({data,vehicle,scoped,active}){
  const now=Date.now(), today=day(now), soon=day(now+30*86400000);
  const vehicles=data.vehicles.filter(v=>!vehicle||vehicle===v.id);
  const alerts=[];
  for(const v of vehicles){
    for(const [field,label] of [['insurance_until','Insurance'],['warranty_until','Vehicle warranty'],['battery_warranty_until','Battery warranty']]){
      if(v[field] && v[field]<=soon)alerts.push(v.registration+' · '+label+(v[field]<today?' expired ':' expires ')+v[field]);
    }
    for(const s of data.maintenance_schedules??[]){
      if(s.vehicle_id===v.id && !s.completed_at && s.due_date<=soon)
        alerts.push(v.registration+' · '+s.title+(s.due_date<today?' overdue since ':' due ')+s.due_date);
    }
  }
  const visits=active.filter(b=>Date.parse(b.appointment)>=now).sort((a,b)=>a.appointment.localeCompare(b.appointment));
  const activity=scoped.flatMap(b=>[
    {time:b.created_at,text:b.service+' · Requested'},
    ...data.service_stage_updates.filter(u=>u.booking_id===b.id).map(u=>({time:u.created_at,text:b.service+' · '+u.status}))
  ]).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time));
  return {alerts,visits,activity};
}
