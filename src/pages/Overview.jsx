import { useState,useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { useProfile } from '@/hooks/useProfile';
import { getTableAccess } from '@/services/userPermissions';
import { Button } from '@/components/ui/button';
import AppIcon from '@/components/AppIcon';
import { Header,Panel,Stats,State,VehicleSelect,VehicleImage,Datum,Badge } from '@/components/ev/Primitives';
import { SpendChart,TypesChart } from '@/components/ev/Analytics';
import BookingProgress from '@/components/ev/BookingProgress';
import { FIELDS,read,metrics,bucket,money,date,invoicePDF,isoDay,MONTHS,SERVICE_TYPES,BOOKING_STATUS } from '@/components/ev/domain';
const {eq,and,or,isIn,between,gte}=sdk.filters;
export const route={path:'/',layout:'owner',access:'authenticated'};
export const nav={icon:'LayoutDashboard',label:'Overview',order:10,profiles:null};
export default function Overview() {
  const user=useSelector(s=>s.user.user);
  const {profile}=useProfile();
  const [vehicle,setVehicle]=useState(()=>sessionStorage.getItem('smartev.vehicle') || '');
  const {data:vehicles,loading:vehiclesLoading,error:vehiclesError,run:refetchVehicles}=useFetch(()=>read(sdk.table('vehicles_c').select(FIELDS.vehicles_c).orderBy('make_c').page(1,100)),[]);
  useEffect(()=>{ if(!vehicle && vehicles?.rows?.[0]) setVehicle(vehicles.rows[0].Id); },[vehicles,vehicle]);
  useEffect(()=>{ if(vehicle) sessionStorage.setItem('smartev.vehicle',vehicle); },[vehicle]);
  const scope=vehicle ? eq('vehicle_c',vehicle) : null;
  const within=f=>scope ? and(scope,f) : f;
  const today=isoDay(new Date());
  const soon=isoDay(new Date(Date.now()+30*86400000));
  const year=new Date().getFullYear();
  const {data:summary,loading:summaryLoading,error:summaryError,run:refetchSummary}=useFetch(async()=>{
    const [book,invoice,schedule,notice]=await Promise.all([
      metrics('serviceBookings_c',[bucket('active','Id','count',within(isIn('bookingStatus_c',BOOKING_STATUS.slice(1,4)))),bucket('done','Id','count',within(eq('bookingStatus_c',BOOKING_STATUS[4]))),...SERVICE_TYPES.map((s,i)=>bucket(`type${i}`,'Id','count',within(eq('serviceType_c',s))))]),
      metrics('invoices_c',[bucket('spend','totalAmount_c','sum',scope),...MONTHS.map((m,i)=>bucket(`month${i}`,'totalAmount_c','sum',within(and(eq('invoiceMonth_c',m),between('serviceDate_c',`${year}-01-01`,`${year}-12-31`)))))]),
      metrics('maintenanceSchedules_c',[bucket('upcoming','Id','count',within(and(eq('isCompleted_c',false),between('scheduledDate_c',today,soon)))),bucket('overdue','Id','count',within(eq('isOverdue_c',true)))]),
      metrics('notifications_c',[bucket('unread','Id','count',eq('isRead_c',false))]),
    ]);
    return {book,invoice,schedule,notice};
  },[vehicle,today,soon,year]);
  const {data:widgets,loading:widgetsLoading,error:widgetsError,run:refetchWidgets}=useFetch(async()=>{
    const [active,last,next,latestInvoice,warranty]=await Promise.all([
      read(sdk.table('serviceBookings_c').select(FIELDS.serviceBookings_c).where(within(isIn('bookingStatus_c',BOOKING_STATUS.slice(1,4)))).orderBy('expectedCompletion_c').page(1,1)),
      read(sdk.table('serviceRecords_c').select(FIELDS.serviceRecords_c).where(scope || gte('serviceDate_c','1900-01-01')).orderByDesc('serviceDate_c').page(1,1)),
      read(sdk.table('maintenanceSchedules_c').select(FIELDS.maintenanceSchedules_c).where(within(eq('isCompleted_c',false))).orderBy('scheduledDate_c').page(1,1)),
      read(sdk.table('invoices_c').select(FIELDS.invoices_c).where(scope || gte('serviceDate_c','1900-01-01')).orderByDesc('serviceDate_c').page(1,1)),
      read(sdk.table('vehicles_c').select(FIELDS.vehicles_c).where(or(between('vehicleWarrantyExpiry_c',today,soon),between('batteryWarrantyExpiry_c',today,soon))).page(1,5)),
    ]);
    return {active:active.rows[0],last:last.rows[0],next:next.rows[0],invoice:latestInvoice.rows[0],warranty:warranty.rows};
  },[vehicle,today,soon]);
  const selected=vehicles?.rows?.find(v=>String(v.Id)===String(vehicle));
  const active=widgets?.active;
  return <div>
    <Header title={`Welcome back, ${user?.FirstName || user?.firstName || 'EV owner'}`} subtitle="A clear view of your EV. A little less to think about.">
      <Button asChild variant="outline" size="icon" className="relative h-11 w-11" aria-label={`${summary?.notice?.unread ?? 0} unread notifications`}><Link to="/notifications"><AppIcon name="Bell" className="h-4 w-4"/>{Number(summary?.notice?.unread)>0 && <span className="absolute -right-1 -top-1 rounded-full bg-primary px-1.5 py-0.5 text-[9px] text-primary-foreground">{summary.notice.unread}</span>}</Link></Button>
      <VehicleSelect vehicles={vehicles?.rows} value={vehicle} onChange={setVehicle} all={false}/>
    </Header>
    {Number(summary?.schedule?.overdue)>0 && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-border bg-warning-muted p-3 text-sm text-warning"><span className="flex items-center gap-2"><AppIcon name="TriangleAlert" className="h-4 w-4"/>One of your vehicles has overdue maintenance.</span><Link to="/maintenance" className="font-semibold underline hover:no-underline focus-visible:ring-2">View schedule</Link></div>}
    {(widgets?.warranty ?? []).length>0 && <div className="mb-4 rounded-lg border border-warning-border bg-warning-muted p-3 text-sm text-warning">Warranty expires within 30 days: {(widgets.warranty ?? []).map(v=>`${v.make_c} ${v.model_c}`).join(', ')}. <Link to="/vehicles" className="font-bold underline">Review vehicles</Link></div>}
    <State loading={summaryLoading} error={summaryError} retry={refetchSummary}><Stats items={[
      {label:'Active services',value:summary?.book?.active,icon:'Wrench'},
      {label:'Upcoming maintenance',value:summary?.schedule?.upcoming,icon:'CalendarClock',note:'Next 30 days'},
      {label:'Completed services',value:summary?.book?.done,icon:'CircleCheck'},
      {label:'Maintenance expenditure',value:money(summary?.invoice?.spend),icon:'Receipt',note:'All recorded invoices'},
    ]}/></State>
    <State loading={vehiclesLoading || widgetsLoading} error={vehiclesError || widgetsError} retry={()=>{refetchVehicles();refetchWidgets();}} empty={!selected} message="Register your first EV to see its service story." cta="Add vehicle" to={getTableAccess(profile,'vehicles_c').canCreate ? '/vehicles?add=1' : null}>
      {selected && <div className="grid gap-5 lg:grid-cols-3">
        <Panel active className="overflow-hidden p-0 md:p-0 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 md:p-6"><div><p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Your vehicle</p><h2 className="mt-1 font-heading text-2xl font-extrabold">{selected.make_c} {selected.model_c}</h2><p className="mt-1 text-xs text-muted-foreground">{selected.registrationNumber_c} · {selected.manufacturingYear_c}</p></div><Badge value={selected.maintenanceStatus_c}/></div>
          <VehicleImage record={selected} className="h-52 rounded-none md:h-72"/>
          <div className="grid grid-cols-3 gap-4 border-b border-border p-5 md:p-6"><Datum label="Odometer">{Number(selected.odometerReading_c ?? 0).toLocaleString()} km</Datum><Datum label="Last service">{date(widgets?.last?.serviceDate_c)}</Datum><Datum label="Next service">{date(widgets?.next?.scheduledDate_c)}</Datum></div>
          <div className="flex items-center justify-between p-5"><span className="text-xs text-muted-foreground">Service data, not live telemetry.</span><Button asChild variant="outline" className="h-10 px-4 text-xs"><Link to={`/vehicles/${selected.Id}`}>View vehicle details <AppIcon name="ArrowUpRight" className="ml-2 h-4 w-4"/></Link></Button></div>
        </Panel>
        <Panel active={!!active} className="flex flex-col"><div className="mb-6 flex items-center justify-between"><h2 className="font-heading font-bold">Active service</h2><AppIcon name="Wrench" className="h-4 w-4 text-primary"/></div>{active ? <><p className="font-mono text-xs text-muted-foreground">{active.bookingId_c || active.Name}</p><h3 className="mt-3 font-heading text-xl font-bold">{active.serviceType_c}</h3><p className="mb-5 mt-2 text-sm text-muted-foreground">{active.serviceCentre_c?.Name}</p><Badge value={active.bookingStatus_c}/><div className="my-6"><BookingProgress id={active.Id}/></div><Datum label="Expected completion">{date(active.expectedCompletion_c,true)}</Datum><p className="mb-6 mt-3 text-xs text-muted-foreground">Updated {date(active.ModifiedOn,true)}</p><Button asChild className="mt-auto h-11 w-full font-semibold"><Link to={`/tracking/${active.Id}`}>Track service <AppIcon name="ArrowRight" className="ml-2 h-4 w-4"/></Link></Button></> : <div className="flex flex-1 flex-col items-start justify-center"><AppIcon name="CircleCheck" className="mb-4 h-10 w-10 text-success"/><h3 className="font-semibold">No service in progress</h3><p className="mb-6 mt-2 text-sm text-muted-foreground">Book your next visit when your EV needs care.</p><Button asChild className="h-11"><Link to="/book-service">Book a Service</Link></Button></div>}</Panel>
      </div>}
    </State>
    <div className="my-6 grid grid-cols-2 gap-3 md:grid-cols-4">{[['Book a Service','CalendarPlus','/book-service'],['Track My Vehicle','MapPin','/tracking'],['View Service History','ClipboardList','/history']].map(([label,icon,to])=><Link key={to} to={to} className="flex min-h-14 items-center gap-3 rounded-lg border border-border bg-card px-4 text-xs font-semibold transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"><AppIcon name={icon} className="h-4 w-4 text-primary"/>{label}</Link>)}<button type="button" disabled={!widgets?.invoice} onClick={()=>invoicePDF(widgets.invoice)} className="flex min-h-14 items-center gap-3 rounded-lg border border-border bg-card px-4 text-left text-xs font-semibold hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"><AppIcon name="Download" className="h-4 w-4 text-primary"/>Download latest invoice</button></div>
    <div className="grid gap-5 lg:grid-cols-2"><SpendChart values={summary?.invoice}/><TypesChart values={summary?.book}/></div>
  </div>;
}