import { useState } from 'react';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { Button } from '@/components/ui/button';
import AppIcon from '@/components/AppIcon';
import { Header,Panel,State,TabsBar,VehicleSelect,ScheduleItem } from '@/components/ev/Primitives';
import { FIELDS,read,isoDay,download } from '@/components/ev/domain';
import { cn } from '@/lib/utils';
const {eq,and,between,gt}=sdk.filters;
export const route={path:'/maintenance',layout:'owner',access:'authenticated'};
export const nav={icon:'CalendarClock',label:'Maintenance Schedule',order:50,profiles:null};
export default function MaintenanceSchedule(){
  const [view,setView]=useState('Calendar');
  const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
  const [selected,setSelected]=useState(isoDay(new Date()));
  const [vehicle,setVehicle]=useState('');
  const start=isoDay(month),end=isoDay(new Date(month.getFullYear(),month.getMonth()+1,0));
  const today=isoDay(new Date()),soon=isoDay(new Date(Date.now()+30*86400000));
  const scope=f=>vehicle ? and(eq('vehicle_c',vehicle),f) : f;
  const {data:vehicles}=useFetch(()=>read(sdk.table('vehicles_c').select(FIELDS.vehicles_c).orderBy('make_c').page(1,100)),[]);
  const {data,loading,error,run:refetchSchedule}=useFetch(async()=>{
    if(view==='Calendar'){
      const [days,agenda]=await Promise.all([
        read(sdk.table('maintenanceSchedules_c').select(FIELDS.maintenanceSchedules_c).where(scope(between('scheduledDate_c',start,end))).orderBy('scheduledDate_c').page(1,100)),
        read(sdk.table('maintenanceSchedules_c').select(FIELDS.maintenanceSchedules_c).where(scope(eq('scheduledDate_c',selected))).page(1,100)),
      ]);
      return {days:days.rows,agenda:agenda.rows};
    }
    const groups=await Promise.all([
      read(sdk.table('maintenanceSchedules_c').select(FIELDS.maintenanceSchedules_c).where(scope(and(eq('isOverdue_c',true),eq('isCompleted_c',false)))).orderBy('scheduledDate_c').page(1,100)),
      read(sdk.table('maintenanceSchedules_c').select(FIELDS.maintenanceSchedules_c).where(scope(and(eq('isOverdue_c',false),eq('isCompleted_c',false),between('scheduledDate_c',today,soon)))).orderBy('scheduledDate_c').page(1,100)),
      read(sdk.table('maintenanceSchedules_c').select(FIELDS.maintenanceSchedules_c).where(scope(and(eq('isCompleted_c',false),gt('scheduledDate_c',soon)))).orderBy('scheduledDate_c').page(1,100)),
    ]);
    return {groups:groups.map(r=>r.rows)};
  },[view,month,selected,vehicle,today,soon]);
  async function exportCalendar(){
    try{
      let page=1,rows=[],more=true;
      while(more){const r=await read(sdk.table('maintenanceSchedules_c').select(FIELDS.maintenanceSchedules_c).where(scope(and(eq('isCompleted_c',false),gt('scheduledDate_c',today)))).orderBy('scheduledDate_c').page(page++,100));rows.push(...r.rows);more=r.hasMore;}
      const escape=s=>String(s ?? '').replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;');
      const events=rows.map(r=>`BEGIN:VEVENT\r\nUID:${r.Id}@smartev\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')}\r\nDTSTART;VALUE=DATE:${r.scheduledDate_c.replaceAll('-','')}\r\nSUMMARY:${escape(r.scheduleType_c+' - '+r.vehicle_c?.Name)}\r\nDESCRIPTION:${escape(r.notes_c)}\r\nEND:VEVENT`).join('\r\n');
      download('smartev-maintenance.ics',`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//SmartEV//Maintenance//EN\r\n${events}\r\nEND:VCALENDAR`,'text/calendar');
    }catch(e){console.error(`Maintenance export failed: ${e.message}`);setExportError(e.message);}
  }
  const [exportError,setExportError]=useState('');
  const offset=(month.getDay()+6)%7,days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  return <div><Header title="Maintenance Schedule" subtitle="Recorded appointments, reminders and warranty dates."><Button variant="outline" className="h-11 text-xs" onClick={exportCalendar}>Export calendar</Button><TabsBar values={['Calendar','List']} value={view} onChange={setView}/></Header>{exportError && <p className="mb-4 text-sm text-destructive">{exportError}</p>}<div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Button variant="outline" size="icon" aria-label="Previous month" onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()-1,1))}><AppIcon name="ChevronLeft" className="h-4 w-4"/></Button><h2 className="min-w-36 text-center font-heading font-bold">{month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</h2><Button variant="outline" size="icon" aria-label="Next month" onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()+1,1))}><AppIcon name="ChevronRight" className="h-4 w-4"/></Button><Button variant="ghost" onClick={()=>{setMonth(new Date(new Date().getFullYear(),new Date().getMonth(),1));setSelected(today);}}>Today</Button></div><VehicleSelect vehicles={vehicles?.rows} value={vehicle} onChange={setVehicle}/></div><State loading={loading} error={error} retry={refetchSchedule}>{view==='Calendar' ? <div><Panel className="p-3 md:p-6"><div className="grid grid-cols-7">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=><div key={x} className="pb-3 text-center text-[10px] font-semibold text-muted-foreground">{x}</div>)}{Array.from({length:offset},(_,i)=><div key={`blank${i}`}/>) }{Array.from({length:days},(_,i)=>{
    const day=isoDay(new Date(month.getFullYear(),month.getMonth(),i+1));
    const event=data?.days?.find(r=>r.scheduledDate_c===day);
    return <button type="button" key={day} onClick={()=>setSelected(day)} aria-label={`${day}${event ? ', maintenance scheduled' : ''}`} className={cn('flex min-h-16 flex-col items-center gap-2 rounded-md border border-transparent p-2 text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring md:min-h-24',selected===day && 'border-primary bg-secondary font-bold',day===today && 'underline underline-offset-4')}><span>{i+1}</span>{event && <span className={cn('h-1.5 w-1.5 rounded-full',event.isOverdue_c ? 'bg-destructive' : event.isCompleted_c ? 'bg-success' : 'bg-warning')}/>}</button>;
  })}</div><div className="mt-4 flex gap-4 text-[10px] text-muted-foreground"><span>● Overdue</span><span>● Upcoming</span><span>● Completed</span></div></Panel><h2 className="mb-4 mt-6 font-heading text-lg font-bold">Agenda · {selected}</h2><State empty={!data?.agenda?.length} message="No maintenance recorded for this day." to={null}><div className="space-y-3">{(data?.agenda ?? []).map(r=><ScheduleItem key={r.Id} record={r}/>)}</div></State></div> : <div className="space-y-8">{['Overdue','Upcoming · next 30 days','Future'].map((label,i)=><section key={label}><h2 className={cn('mb-4 font-heading text-lg font-bold',i===0 && 'text-destructive')}>{label}</h2><State empty={!data?.groups?.[i]?.length} message={i===0 ? 'No overdue maintenance.' : 'All caught up in this period.'} icon="CircleCheck" to={null}><div className="space-y-3">{(data?.groups?.[i] ?? []).map(r=><ScheduleItem key={r.Id} record={r}/>)}</div></State></section>)}</div>}</State></div>;
}