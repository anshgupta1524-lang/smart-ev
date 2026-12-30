import { useState } from 'react';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { Button } from '@/components/ui/button';
import Report from '@/components/ev/Report';
import { Header,Stats,Panel,State,VehicleSelect,Badge,control } from '@/components/ev/Primitives';
import { FIELDS,read,metrics,bucket,money,date,CATEGORIES,download } from '@/components/ev/domain';
const {eq,and,or,contains,isIn,gte,lte}=sdk.filters;
export const route={path:'/history',layout:'owner',access:'authenticated'};
export const nav={icon:'ClipboardList',label:'Service History',order:60,profiles:null};
export default function ServiceHistory(){
  const [vehicle,setVehicle]=useState('');
  const [category,setCategory]=useState('');
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [search,setSearch]=useState('');
  const [limit,setLimit]=useState(20);
  const [report,setReport]=useState(null);
  const [exporting,setExporting]=useState(false);
  const [exportProgress,setExportProgress]=useState(0);
  const [exportError,setExportError]=useState('');
  const {data:vehicles}=useFetch(()=>read(sdk.table('vehicles_c').select(FIELDS.vehicles_c).orderBy('make_c').page(1,100)),[]);
  async function filters(){
    const f=[];
    if(vehicle) f.push(eq('vehicle_c',vehicle));
    if(category) f.push(eq('maintenanceCategory_c',category));
    if(from) f.push(gte('serviceDate_c',from));
    if(to) f.push(lte('serviceDate_c',to));
    if(search){
      const [centres,bookings]=await Promise.all([
        read(sdk.table('serviceCentres_c').select(['Name']).where(contains('Name',search)).page(1,100)),
        read(sdk.table('serviceBookings_c').select(['Name','bookingId_c']).where(or(contains('bookingId_c',search),contains('Name',search))).page(1,100)),
      ]);
      f.push(or(contains('Name',search),isIn('serviceCentre_c',centres.rows.map(c=>c.Id)),isIn('booking_c',bookings.rows.map(b=>b.Id))));
    }
    return f.length ? and(...f) : null;
  }
  const {data,loading,error,run:refetchHistory}=useFetch(async()=>{
    const f=await filters();
    let q=sdk.table('serviceRecords_c').select(FIELDS.serviceRecords_c);
    if(f) q=q.where(f);
    const [records,stats]=await Promise.all([read(q.orderByDesc('serviceDate_c').page(1,limit)),metrics('serviceRecords_c',[bucket('count','Id','count',f),bucket('spend','totalCost_c','sum',f)])]);
    return {...records,stats};
  },[vehicle,category,from,to,search,limit]);
  const change=(setter,value)=>{setter(value);setLimit(20);};
  async function exportCSV(){
    setExporting(true);setExportProgress(0);setExportError('');
    try{
      const f=await filters();let page=1,more=true,rows=[];
      while(more){let q=sdk.table('serviceRecords_c').select(FIELDS.serviceRecords_c);if(f)q=q.where(f);const r=await read(q.orderByDesc('serviceDate_c').page(page++,100));rows.push(...r.rows);more=r.hasMore;setExportProgress(r.total ? Math.min(100,Math.round(rows.length/r.total*100)) : 100);}
      const quote=v=>`"${String(v ?? '').replaceAll('"','""')}"`;
      download('smartev-service-history.csv',[['Date','Booking','Vehicle','Centre','Category','Odometer km','Total GBP'].map(quote).join(','),...rows.map(r=>[r.serviceDate_c,r.booking_c?.Name,r.vehicle_c?.Name,r.serviceCentre_c?.Name,r.maintenanceCategory_c,r.odometerAtService_c,r.totalCost_c].map(quote).join(','))].join('\r\n'),'text/csv');
    }catch(e){setExportError(e.message);console.error(`History export failed: ${e.message}`);}finally{setExporting(false);}
  }
  return <div><Header title="Service History" subtitle="Your EV's care, recorded in full."><Button variant="outline" className="h-11 text-xs" disabled={exporting} onClick={exportCSV}>{exporting ? `Exporting ${exportProgress}%` : 'Export CSV'}</Button></Header>{exportError && <p className="mb-4 text-sm text-destructive">{exportError}</p>}<Stats items={[{label:'Recorded services',value:data?.stats?.count,icon:'ClipboardList'},{label:'Recorded service cost',value:money(data?.stats?.spend),icon:'Receipt'}]}/><div className="mb-6 flex flex-wrap gap-3"><VehicleSelect vehicles={vehicles?.rows} value={vehicle} onChange={v=>change(setVehicle,v)}/><select className={control} aria-label="Maintenance category" value={category} onChange={e=>change(setCategory,e.target.value)}><option value="">All categories</option>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select><input type="date" aria-label="Service date from" className={control} value={from} onChange={e=>change(setFrom,e.target.value)}/><input type="date" aria-label="Service date to" className={control} value={to} onChange={e=>change(setTo,e.target.value)}/><input aria-label="Search history" placeholder="Booking or service centre" className={`${control} min-w-48 flex-1`} value={search} onChange={e=>change(setSearch,e.target.value)}/></div><State loading={loading} error={error} retry={refetchHistory} empty={!data?.rows?.length} message="No service records match this view."><Panel className="overflow-hidden p-0 md:p-0"><div className="hidden grid-cols-[1fr_1.3fr_1.5fr_1fr_auto] gap-4 border-b border-border bg-muted px-5 py-3 text-[10px] uppercase tracking-wider text-muted-foreground md:grid"><span>Service date</span><span>Vehicle / booking</span><span>Centre / category</span><span>Odometer</span><span>Cost / report</span></div>{(data?.rows ?? []).map(r=><div key={r.Id} className="grid gap-4 border-b border-border p-5 last:border-0 hover:bg-accent/20 md:grid-cols-[1fr_1.3fr_1.5fr_1fr_auto] md:items-center"><span className="text-sm font-semibold">{date(r.serviceDate_c)}</span><div><p className="text-sm font-semibold">{r.vehicle_c?.Name}</p><p className="mt-1 font-mono text-[10px] text-muted-foreground">{r.booking_c?.Name || 'Not linked'}</p></div><div><p className="mb-2 text-xs text-muted-foreground">{r.serviceCentre_c?.Name}</p><Badge value={r.maintenanceCategory_c}/></div><span className="text-xs text-muted-foreground">{Number(r.odometerAtService_c ?? 0).toLocaleString()} km</span><div className="flex items-center gap-3 md:flex-col md:items-end"><span className="font-bold">{money(r.totalCost_c)}</span><Button variant="outline" className="h-9 text-xs" onClick={()=>setReport(r)}>View report</Button></div></div>)}</Panel>{data?.hasMore && <Button variant="outline" className="mt-5 h-11 px-6" onClick={()=>setLimit(n=>n+20)}>Load more records</Button>}</State><Report record={report} onClose={()=>setReport(null)}/></div>;
}