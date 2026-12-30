import { useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { useProfile } from '@/hooks/useProfile';
import { getTableAccess } from '@/services/userPermissions';
import { Button } from '@/components/ui/button';
import { AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel,AlertDialogAction } from '@/components/ui/alert-dialog';
import AppIcon from '@/components/AppIcon';
import VehicleEditor from '@/components/ev/VehicleEditor';
import { Header,Panel,State,VehicleImage,Badge,Datum,control } from '@/components/ev/Primitives';
import { FIELDS,read,write,VEHICLE_STATUS,date } from '@/components/ev/domain';
const {eq,or,and,contains}=sdk.filters;
export const route={path:'/vehicles',layout:'owner',access:'authenticated'};
export const nav={icon:'Car',label:'My Vehicles',order:20,profiles:null};
export default function MyVehicles() {
  const {profile}=useProfile();
  const access=getTableAccess(profile,'vehicles_c');
  const [params]=useSearchParams();
  const [editor,setEditor]=useState(params.has('add'));
  const [edit,setEdit]=useState(null);
  const [remove,setRemove]=useState(null);
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('');
  const [sort,setSort]=useState('recent');
  const [page,setPage]=useState(1);
  const [deleting,setDeleting]=useState(false);
  const {data,loading,error,run:refetchVehicles}=useFetch(()=>{
    const filters=[];
    if(search) filters.push(or(contains('make_c',search),contains('model_c',search),contains('registrationNumber_c',search)));
    if(status) filters.push(eq('maintenanceStatus_c',status));
    let q=sdk.table('vehicles_c').select(FIELDS.vehicles_c);
    if(filters.length) q=q.where(and(...filters));
    q=sort==='make' ? q.orderBy('make_c') : q.orderByDesc('CreatedOn');
    return read(q.page(page,12));
  },[search,status,sort,page]);
  const {data:schedules,error:scheduleError,run:refetchSchedules}=useFetch(()=>read(sdk.table('maintenanceSchedules_c').select(FIELDS.maintenanceSchedules_c).where(eq('isCompleted_c',false)).orderBy('scheduledDate_c').page(1,100)),[]);
  async function deleteVehicle(){
    if(!remove || !access.canDelete) return;
    setDeleting(true);
    const saved=await write('vehicles_c','remove',remove.Id);
    setDeleting(false);
    if(saved){setRemove(null);refetchVehicles();}
  }
  return <div><Header title="My Vehicles" subtitle="Every EV. One place for its care.">{access.canCreate && <Button className="h-11 gap-2 px-5 font-semibold" onClick={()=>{setEdit(null);setEditor(true);}}><AppIcon name="Plus" className="h-4 w-4"/>Add vehicle</Button>}</Header><div className="mb-6 flex flex-wrap gap-3"><input aria-label="Search vehicles" placeholder="Make, model or registration" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} className={`${control} min-w-48 flex-1`}/><select aria-label="Maintenance status" className={control} value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">All statuses</option>{VEHICLE_STATUS.map(s=><option key={s}>{s}</option>)}</select><select aria-label="Sort vehicles" className={control} value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}><option value="recent">Recently added</option><option value="make">Make A–Z</option></select></div>{scheduleError && <p className="mb-4 text-sm text-destructive">Schedule dates unavailable. <button type="button" onClick={refetchSchedules} className="underline">Retry</button></p>}<State loading={loading} error={error} retry={refetchVehicles} empty={!data?.rows?.length} message="Register your first EV, or clear your filters." cta="Add vehicle" to={access.canCreate ? '/vehicles?add=1' : null}><div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{(data?.rows ?? []).map(record=>{
    const next=schedules?.rows?.find(s=>String(s.vehicle_c?.Id)===String(record.Id));
    const warranty=record.vehicleWarrantyExpiry_c && (new Date(record.vehicleWarrantyExpiry_c).getTime()-Date.now())<60*86400000;
    return <Panel key={record.Id} active={record.maintenanceStatus_c===VEHICLE_STATUS[0]} className="overflow-hidden p-0 md:p-0"><VehicleImage record={record} className="h-44 rounded-none"/><div className="p-5"><div className="mb-3 flex items-start justify-between gap-2"><div><h2 className="font-heading text-lg font-bold">{record.make_c} {record.model_c}</h2><p className="mt-1 text-xs text-muted-foreground">{record.registrationNumber_c} · {record.manufacturingYear_c}</p></div>{warranty && <AppIcon name="ShieldAlert" className="h-5 w-5 text-warning" title="Vehicle warranty expires soon or has expired"/>}</div><Badge value={record.maintenanceStatus_c}/><div className="my-5 grid grid-cols-2 gap-3"><Datum label="Odometer">{Number(record.odometerReading_c ?? 0).toLocaleString()} km</Datum><Datum label="Next service">{date(next?.scheduledDate_c)}</Datum></div><div className="flex gap-2 border-t border-border pt-4"><Button asChild variant="outline" className="h-10 flex-1 text-xs"><Link to={`/vehicles/${record.Id}`}>View details</Link></Button>{access.canUpdate && <Button variant="ghost" size="icon" className="h-10 w-10" aria-label={`Edit ${record.Name}`} onClick={()=>{setEdit(record);setEditor(true);}}><AppIcon name="Pencil" className="h-4 w-4"/></Button>}{access.canDelete && <Button variant="ghost" size="icon" className="h-10 w-10 text-destructive" aria-label={`Delete ${record.Name}`} onClick={()=>setRemove(record)}><AppIcon name="Trash2" className="h-4 w-4"/></Button>}</div></div></Panel>;
  })}</div></State><div className="mt-6 flex items-center justify-between text-xs text-muted-foreground"><span>{data?.total ?? 0} vehicles</span><div className="flex gap-2"><Button variant="outline" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><Button variant="outline" disabled={!data?.hasMore} onClick={()=>setPage(p=>p+1)}>Next</Button></div></div><VehicleEditor open={editor} onOpenChange={setEditor} record={edit} onSaved={refetchVehicles}/><AlertDialog open={!!remove} onOpenChange={v=>!v && setRemove(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete this vehicle?</AlertDialogTitle><AlertDialogDescription>Vehicles with existing bookings or service records cannot be deleted. This keeps your service history intact.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep vehicle</AlertDialogCancel><AlertDialogAction disabled={deleting} onClick={deleteVehicle} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{deleting ? 'Deleting…' : 'Delete vehicle'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div>;
}