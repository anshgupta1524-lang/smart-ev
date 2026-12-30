import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { Button } from '@/components/ui/button';
import { Header,Panel,Stats,State,Badge,TabsBar,control } from '@/components/ev/Primitives';
import BookingProgress from '@/components/ev/BookingProgress';
import { FIELDS,read,metrics,bucket,date,BOOKING_STATUS } from '@/components/ev/domain';
const {eq,not,isIn,and,contains,or}=sdk.filters;
export const route={path:'/tracking',layout:'owner',access:'authenticated'};
export const nav={icon:'MapPin',label:'Service Tracking',order:40,profiles:null};
export default function ServiceTracking() {
  const [tab,setTab]=useState('All Active');
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const {data:bookings,loading,error,run:refetchBookings}=useFetch(()=>{
    const filters=[not(isIn('bookingStatus_c',BOOKING_STATUS.slice(4)))];
    if(tab!=='All Active') filters.push(eq('bookingStatus_c',tab));
    if(search) filters.push(or(contains('bookingId_c',search),contains('Name',search)));
    return read(sdk.table('serviceBookings_c').select(FIELDS.serviceBookings_c).where(and(...filters)).orderBy('expectedCompletion_c').page(page,20));
  },[tab,search,page]);
  const {data:stats,error:statsError,run:refetchStats}=useFetch(()=>metrics('serviceBookings_c',BOOKING_STATUS.slice(1,4).map(s=>bucket(s,'Id','count',eq('bookingStatus_c',s)))),[]);
  return <div><Header title="Service Tracking" subtitle="Follow the work. Know what's next."><Button asChild className="h-11 text-xs"><Link to="/book-service">Book a Service</Link></Button></Header>{statsError ? <State error={statsError} retry={refetchStats}/> : <Stats items={BOOKING_STATUS.slice(1,4).map(s=>({label:s,value:stats?.[s],icon:'Wrench'}))}/>}<div className="mb-6 flex flex-wrap gap-3"><TabsBar values={['All Active',BOOKING_STATUS[1],BOOKING_STATUS[3]]} value={tab} onChange={v=>{setTab(v);setPage(1);}}/><input className={`${control} min-w-48 flex-1`} placeholder="Search booking reference" aria-label="Search bookings" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></div><State loading={loading} error={error} retry={refetchBookings} empty={!bookings?.rows?.length} message="No active services match this view."><div className="space-y-4">{(bookings?.rows ?? []).map(r=><Panel key={r.Id} active={r.bookingStatus_c===BOOKING_STATUS[1]}><div className="grid items-center gap-5 md:grid-cols-[1fr_1fr_auto]"><div><p className="font-mono text-xs text-muted-foreground">{r.bookingId_c || r.Name}</p><h2 className="mt-2 font-heading text-lg font-bold">{r.vehicle_c?.Name}</h2><p className="mt-1 text-xs text-muted-foreground">{r.serviceCentre_c?.Name}</p><p className="mt-2 text-sm">{r.serviceType_c}</p></div><div><Badge value={r.bookingStatus_c}/><div className="my-4"><BookingProgress id={r.Id}/></div><p className="text-xs text-muted-foreground">Expected {date(r.expectedCompletion_c,true)}</p></div><Button asChild className="h-11 px-6 font-semibold"><Link to={`/tracking/${r.Id}`}>Track service →</Link></Button></div></Panel>)}</div></State><div className="mt-5 flex justify-end gap-2"><Button variant="outline" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><Button variant="outline" disabled={!bookings?.hasMore} onClick={()=>setPage(p=>p+1)}>Next</Button></div></div>;
}