import { useEffect,useState } from 'react';
import { sdk } from '@/services/sdk';
import { useProfile } from '@/hooks/useProfile';
import { getFieldAccess,getTableAccess } from '@/services/userPermissions';
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import FilePicker from '@/components/FilePicker';
import { PHOTO_CONFIG,VEHICLE_STATUS,write } from './domain';
import { control } from './Primitives';

const identity=[['make_c','Make','text'],['model_c','Model','text'],['registrationNumber_c','Registration number','text'],['vin_c','VIN / chassis number','text'],['purchaseDate_c','Purchase date','date'],['manufacturingYear_c','Manufacturing year','number']];
const specs=[['vehicleColor_c','Colour','text'],['odometerReading_c','Odometer (km)','number'],['batteryCapacityKwh_c','Battery capacity (kWh)','number'],['vehicleWarrantyExpiry_c','Vehicle warranty expiry','date'],['batteryWarrantyExpiry_c','Battery warranty expiry','date']];
export default function VehicleEditor({open,onOpenChange,record,onSaved}) {
  const {profile}=useProfile();
  const access=getTableAccess(profile,'vehicles_c');
  const [form,setForm]=useState({});
  const [saving,setSaving]=useState(false);
  useEffect(()=>{ if(open) setForm(record ? {...record,vehiclePhoto_c:record.vehiclePhoto_c ?? []} : {vehiclePhoto_c:[],maintenanceStatus_c:VEHICLE_STATUS[2]}); },[open,record]);
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  async function save(e) {
    e.preventDefault();
    if (record ? !access.canUpdate : !access.canCreate) return;
    const payload={Name:`${form.make_c ?? ''} ${form.model_c ?? ''}`};
    const fields=record ? specs : [...identity,...specs];
    for (const [k,,type] of fields) {
      const a=getFieldAccess(profile,'vehicles_c',k);
      if (!a.hidden && !a.readOnly && form[k] !== undefined && form[k] !== '') payload[k]=type==='number' ? Number(form[k]) : form[k];
    }
    if (!record) payload.maintenanceStatus_c=VEHICLE_STATUS[2];
    const photoAccess=getFieldAccess(profile,'vehicles_c','vehiclePhoto_c');
    if (!photoAccess.hidden && !photoAccess.readOnly && (!record || JSON.stringify(form.vehiclePhoto_c)!==JSON.stringify(record.vehiclePhoto_c ?? [])))
      payload.vehiclePhoto_c=record ? sdk.storage.toUpdateFormat(form.vehiclePhoto_c ?? []) : sdk.storage.toCreateFormat(form.vehiclePhoto_c ?? []);
    if(record) payload.Id=record.Id;
    setSaving(true);
    const saved=await write('vehicles_c',record ? 'update' : 'create',payload);
    setSaving(false);
    if(saved) { onSaved(); onOpenChange(false); }
  }
  const field=([k,label,type])=>{
    const a=getFieldAccess(profile,'vehicles_c',k);
    if(a.hidden) return null;
    return <div key={k} className="space-y-2"><Label htmlFor={k} className="text-xs font-medium">{label}</Label><Input id={k} type={type} min={type==='number' ? 0 : undefined} step={k==='batteryCapacityKwh_c' ? '0.1' : undefined} required={identity.some(x=>x[0]===k)} disabled={a.readOnly} className="h-11 rounded-lg bg-card" value={form[k] ?? ''} onChange={e=>set(k,e.target.value)}/></div>;
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="flex max-h-[85vh] flex-col gap-0 p-0 sm:max-w-2xl"><DialogHeader className="shrink-0 border-b border-border p-6"><DialogTitle className="font-heading text-xl">{record ? 'Edit vehicle' : 'Add vehicle'}</DialogTitle><DialogDescription>{record ? 'Update your vehicle specifications and photograph.' : 'Register your EV to keep its care in one place.'}</DialogDescription></DialogHeader><form id="vehicle-form" onSubmit={save} className="flex-1 min-h-0 overflow-y-auto p-6"><div className="space-y-6">{!record && <section><h3 className="mb-4 text-sm font-bold">Vehicle identity</h3><div className="grid gap-4 sm:grid-cols-2">{identity.map(field)}</div></section>}<section><h3 className="mb-4 text-sm font-bold">Specifications & warranty</h3><div className="grid gap-4 sm:grid-cols-2">{specs.map(field)}</div></section>{!getFieldAccess(profile,'vehicles_c','vehiclePhoto_c').hidden && <div className="space-y-2"><Label className="text-xs">Vehicle photograph</Label><FilePicker value={form.vehiclePhoto_c ?? []} onChange={v=>set('vehiclePhoto_c',v)} fieldConfig={PHOTO_CONFIG} maxFiles={3} disabled={getFieldAccess(profile,'vehicles_c','vehiclePhoto_c').readOnly}/></div>}</div></form><DialogFooter className="shrink-0 border-t border-border p-6"><Button variant="outline" className="h-11 px-5" onClick={()=>onOpenChange(false)}>Cancel</Button><Button type="submit" form="vehicle-form" disabled={saving} className="h-11 px-6 font-semibold">{saving ? 'Saving…' : record ? 'Save changes' : 'Add vehicle'}</Button></DialogFooter></DialogContent></Dialog>;
}