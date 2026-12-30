import { useState } from 'react';
import { Link,useParams } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { useProfile } from '@/hooks/useProfile';
import { getTableAccess,getFieldAccess } from '@/services/userPermissions';
import { Button } from '@/components/ui/button';
import VehicleEditor from '@/components/ev/VehicleEditor';
import Report,{InspectionGrid} from '@/components/ev/Report';
import { Header,Panel,State,VehicleImage,Datum,Badge,TabsBar,ScheduleItem,control } from '@/components/ev/Primitives';
import { FIELDS,read,date,money,write,pdf,INSPECTIONS } from '@/components/ev/domain';
const {eq}=sdk.filters;
export const route={path:'/vehicles/:id',layout:'owner',access:'authenticated'};
export default function VehicleDetail() {
  const {id}=useParams();
  const {profile}=useProfile();
  const [tab,setTab]=useState('Overview');
  const [editor,setEditor]=useState(false);
  const [report,setReport]=useState(null);
  const [odometer,setOdometer]=useState('');
  const [saving,setSaving]=useState(false);
  const {data:vehicle,loading:vehicleLoading,error:vehicleError,run:refetchVehicle}=useFetch(async()=>{const r=await sdk.table('vehicles_c').select(FIELDS.vehicles_c).get(id);return r.success ? r.data : null;},[id]);
  const {data:related,loading:relatedLoading,error:relatedError,run:refetchRelated}=useFetch(async()=>{
    const [history,schedule]=await Promise.all([
      read(sdk.table('serviceRecords_c').select(FIELDS.serviceRecords_c).where(eq('vehicle_c',id)).orderByDesc('serviceDate_c').page(1,100)),
      read(sdk.table('maintenanceSchedules_c').select(FIELDS.maintenanceSchedules_c).where(eq('vehicle_c',id)).orderBy('scheduledDate_c').page(1,100)),
    ]);
    return {history:history.rows,schedule:schedule.rows};
  },[id]);
  const canEdit=getTableAccess(profile,'vehicles_c').canUpdate;
  const odoAccess=getFieldAccess(profile,'vehicles_c','odometerReading_c');
  async function saveOdometer(e) {
    e.preventDefault();
    if(!canEdit || odoAccess.hidden || odoAccess.readOnly) return;
    setSaving(true);
    const r=await write('vehicles_c','update',{Id:id,odometerReading_c:Number(odometer)});
    setSaving(false); if(r){setOdometer('');refetchVehicle();}
  }
  const last=related?.history?.[0];
  const next=related?.schedule?.find(s=>!s.isCompleted_c);
  const remaining=v=>v ? `${Math.ceil((new Date(v).getTime()-Date.now())/86400000)} days remaining` : 'Not recorded';
  return <div><Link to="/vehicles" className="mb-5 inline-flex text-xs text-muted-foreground hover:text-primary focus-visible:ring-2">← My Vehicles</Link><Header title={vehicle ? `${vehicle.make_c} ${vehicle.model_c}` : 'Vehicle details'} subtitle={vehicle?.registrationNumber_c}>{vehicle && <><Button variant="outline" className="h-10 text-xs" onClick={()=>pdf('vehicle-summary',[`SmartEV | ${vehicle.Name}`,`Registration: ${vehicle.registrationNumber_c}`,`VIN: ${vehicle.vin_c}`,`Odometer: ${vehicle.odometerReading_c ?? 'Not recorded'} km`,`Battery warranty: ${date(vehicle.batteryWarrantyExpiry_c)}`,`Vehicle warranty: ${date(vehicle.vehicleWarrantyExpiry_c)}`,`Last inspection: ${date(last?.serviceDate_c)}`,...INSPECTIONS.map(([label,k])=>`${label}: ${last?.[k] ?? 'No result recorded'}`)])}>Download summary</Button>{canEdit && <Button className="h-10 text-xs" onClick={()=>setEditor(true)}>Edit vehicle</Button>}</>}</Header><State loading={vehicleLoading} error={vehicleError} retry={refetchVehicle} empty={!vehicle} message="Vehicle not found or unavailable." to="/vehicles" cta="Back to My Vehicles">{vehicle && <><div className="mb-6"><TabsBar values={['Overview','Service History','Maintenance Schedule','Inspection Reports']} value={tab} onChange={setTab}/></div><State loading={relatedLoading} error={relatedError} retry={refetchRelated}>
      {tab==='Overview' && <div className="grid gap-5 lg:grid-cols-3"><Panel className="lg:col-span-2"><VehicleImage record={vehicle} className="mb-6 h-60 md:h-80"/><div className="grid grid-cols-2 gap-5 md:grid-cols-3">{[['VIN',vehicle.vin_c],['Purchased',date(vehicle.purchaseDate_c)],['Manufactured',vehicle.manufacturingYear_c],['Colour',vehicle.vehicleColor_c],['Last service',date(last?.serviceDate_c)],['Next service',date(next?.scheduledDate_c)]].map(([label,value])=><Datum key={label} label={label}>{value}</Datum>)}</div>{!odoAccess.hidden && <div className="mt-6 border-t border-border pt-5"><Datum label="Recorded odometer">{Number(vehicle.odometerReading_c ?? 0).toLocaleString()} km</Datum>{canEdit && !odoAccess.readOnly && <form onSubmit={saveOdometer} className="mt-3 flex gap-2"><input required min="0" step="1" type="number" aria-label="New odometer reading" placeholder="Update km" value={odometer} onChange={e=>setOdometer(e.target.value)} className={`${control} min-w-0 flex-1`}/><Button type="submit" disabled={saving} className="h-11 px-4">Save</Button></form>}</div>}</Panel><Panel><Badge value={vehicle.maintenanceStatus_c}/><h2 className="my-6 font-heading text-xl font-bold">Specifications & cover</h2><div className="space-y-6"><Datum label="Battery capacity">{vehicle.batteryCapacityKwh_c ?? '—'} kWh</Datum><Datum label="Battery warranty">{date(vehicle.batteryWarrantyExpiry_c)}<p className="mt-1 text-xs font-normal text-muted-foreground">{remaining(vehicle.batteryWarrantyExpiry_c)}</p></Datum><Datum label="Vehicle warranty">{date(vehicle.vehicleWarrantyExpiry_c)}<p className="mt-1 text-xs font-normal text-muted-foreground">{remaining(vehicle.vehicleWarrantyExpiry_c)}</p></Datum></div><Button asChild className="mt-8 h-11 w-full"><Link to={`/book-service?vehicle=${id}`}>Book a Service</Link></Button></Panel></div>}
      {tab==='Service History' && <State empty={!related?.history?.length} message="No service records for this vehicle." to={`/book-service?vehicle=${id}`}><div className="space-y-3">{(related?.history ?? []).map(r=><Panel key={r.Id} className="flex flex-wrap items-center justify-between gap-4"><div><h3 className="font-semibold">{r.maintenanceCategory_c}</h3><p className="mt-1 text-xs text-muted-foreground">{date(r.serviceDate_c)} · {r.serviceCentre_c?.Name}</p></div><div className="flex items-center gap-4"><span className="font-bold">{money(r.totalCost_c)}</span><Button variant="outline" className="h-10 text-xs" onClick={()=>setReport(r)}>View report</Button></div></Panel>)}</div></State>}
      {tab==='Maintenance Schedule' && <State empty={!related?.schedule?.length} message="No maintenance dates have been recorded." to={`/book-service?vehicle=${id}`}><div className="space-y-3">{(related?.schedule ?? []).map(r=><ScheduleItem key={r.Id} record={r}/>)}</div></State>}
      {tab==='Inspection Reports' && <State empty={!related?.history?.length} message="Your service centre has not supplied an inspection report yet." to={null}><div className="space-y-5">{(related?.history ?? []).map(r=><Panel key={r.Id}><div className="mb-5 flex justify-between"><h3 className="font-heading font-bold">{r.maintenanceCategory_c}</h3><span className="text-xs text-muted-foreground">{date(r.serviceDate_c)}</span></div><InspectionGrid record={r}/><p className="mt-5 text-sm leading-relaxed text-muted-foreground">{r.technicianRemarks_c}</p></Panel>)}</div></State>}
    </State></>}</State><VehicleEditor open={editor} onOpenChange={setEditor} record={vehicle} onSaved={refetchVehicle}/><Report record={report} onClose={()=>setReport(null)}/></div>;
}