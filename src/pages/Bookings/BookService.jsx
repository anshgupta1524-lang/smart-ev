import { useState,useEffect } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { useProfile } from '@/hooks/useProfile';
import { getTableAccess,getFieldAccess } from '@/services/userPermissions';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import FilePicker from '@/components/FilePicker';
import AppIcon from '@/components/AppIcon';
import { Header,Panel,State,Badge,control } from '@/components/ev/Primitives';
import { FIELDS,read,write,SERVICE_TYPES,ISSUE_CONFIG,date,idOf,scheduleService } from '@/components/ev/domain';
import { cn } from '@/lib/utils';
const steps=['Vehicle','Service','Centre','Appointment','Issue','Review'];
export const route={path:'/book-service',layout:'owner',access:'authenticated'};
export const nav={icon:'CalendarPlus',label:'Book a Service',order:30,profiles:null};
export default function BookService() {
  const [params]=useSearchParams();
  const user=useSelector(s=>s.user.user);
  const {profile}=useProfile();
  const access=getTableAccess(profile,'serviceBookings_c');
  const [step,setStep]=useState(0);
  const [form,setForm]=useState({vehicle_c:params.get('vehicle') || '',serviceType_c:params.has('schedule') ? scheduleService(params.get('schedule')) : '',serviceCentre_c:'',appointmentDate_c:'',issueDescription_c:'',issuePhotos_c:[]});
  const [saving,setSaving]=useState(false);
  const [confirmed,setConfirmed]=useState(null);
  const {data,loading,error,run:refetchOptions}=useFetch(async()=>{
    const [vehicles,centres,prefs]=await Promise.all([
      read(sdk.table('vehicles_c').select(FIELDS.vehicles_c).orderBy('make_c').page(1,100)),
      read(sdk.table('serviceCentres_c').select(FIELDS.serviceCentres_c).orderBy('centreName_c').page(1,100)),
      sdk.admin.fetch('user',{pagingInfo:{limit:1,offset:0},fields:[{field:{Name:'defaultVehicleId_c'}}],where:[{FieldName:'Id',Operator:'EqualTo',Values:[user?.userId ?? user?.Id],Include:true}]}),
    ]);
    return {vehicles:vehicles.rows,centres:centres.rows,defaultVehicle:prefs.data?.[0]?.defaultVehicleId_c};
  },[user?.userId,user?.Id]);
  useEffect(()=>{ if(data?.defaultVehicle && !form.vehicle_c && data.vehicles.some(v=>String(v.Id)===String(data.defaultVehicle))) setForm(f=>({...f,vehicle_c:data.defaultVehicle})); },[data,form.vehicle_c]);
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const selectedVehicle=data?.vehicles?.find(v=>String(v.Id)===String(form.vehicle_c));
  const selectedCentre=data?.centres?.find(c=>String(c.Id)===String(form.serviceCentre_c));
  const valid=[!!selectedVehicle,!!form.serviceType_c,!!selectedCentre && selectedCentre.availableSlots_c>0,!!form.appointmentDate_c && new Date(form.appointmentDate_c)>new Date(),true,true][step];
  const issueAccess=getFieldAccess(profile,'serviceBookings_c','issueDescription_c');
  const photoAccess=getFieldAccess(profile,'serviceBookings_c','issuePhotos_c');
  async function confirm(){
    if(!access.canCreate || !selectedVehicle || !selectedCentre || new Date(form.appointmentDate_c)<=new Date()) return;
    setSaving(true);
    const name=`SEV-${new Date().toISOString().slice(0,10).replaceAll('-','')}-${crypto.randomUUID().slice(0,8).toUpperCase()}`;
    const payload={Name:name};
    for(const k of ['vehicle_c','serviceCentre_c','serviceType_c','appointmentDate_c','issueDescription_c','issuePhotos_c']){
      const a=getFieldAccess(profile,'serviceBookings_c',k);
      if(a.hidden || a.readOnly) continue;
      payload[k]=k==='appointmentDate_c' ? new Date(form[k]).toISOString() : k==='issuePhotos_c' ? sdk.storage.toCreateFormat(form[k]) : form[k];
    }
    const r=await write('serviceBookings_c','create',payload);
    setSaving(false);
    if(r) setConfirmed({...r[0],Name:r[0].Name || name,appointmentDate_c:r[0].appointmentDate_c || payload.appointmentDate_c});
  }
  const choice=(value,selected,click,children,disabled=false)=><button key={value} type="button" disabled={disabled} onClick={click} className={cn('rounded-lg border border-border bg-card p-5 text-left transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40',selected && 'border-l-[3px] border-l-primary bg-secondary')}>{children}</button>;
  if(confirmed) return <div className="mx-auto max-w-2xl"><Header title="Appointment requested" subtitle="Your booking is saved. The service centre will confirm the appointment."/><Panel active className="py-10 text-center"><AppIcon name="CircleCheck" className="mx-auto mb-5 h-12 w-12 text-success"/><p className="text-xs uppercase tracking-widest text-muted-foreground">Booking reference</p><h2 className="my-4 font-mono text-xl font-bold">{confirmed.bookingId_c || confirmed.Name}</h2><p className="text-sm">{date(confirmed.appointmentDate_c,true)}</p><p className="mt-2 text-sm text-muted-foreground">{selectedCentre?.centreName_c}</p><div className="mt-8 flex flex-wrap justify-center gap-3"><Button asChild className="h-11 px-5"><Link to={`/tracking/${confirmed.Id}`}>Track this service</Link></Button><Button variant="outline" className="h-11 px-5" onClick={()=>{setConfirmed(null);setStep(0);setForm({vehicle_c:'',serviceType_c:'',serviceCentre_c:'',appointmentDate_c:'',issueDescription_c:'',issuePhotos_c:[]});}}>Book another service</Button></div></Panel></div>;
  return <div className="mx-auto max-w-4xl"><Header title="Book a Service" subtitle="Schedule maintenance for your EV in a few steps."><Button asChild variant="ghost" className="h-10 text-xs"><Link to="/">Cancel</Link></Button></Header><State loading={loading} error={error} retry={refetchOptions} empty={!data?.vehicles?.length} message="Add a vehicle before booking a service." to="/vehicles?add=1" cta="Add vehicle"><Panel className="p-0 md:p-0"><div className="flex items-center justify-between border-b border-border px-5 py-5 md:px-6">{steps.map((s,i)=><div key={s} className="flex items-center gap-2"><span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold',i<step ? 'bg-success-muted text-success' : i===step ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{i<step ? '✓' : i+1}</span><span className={cn('hidden text-xs sm:block',i===step ? 'font-bold' : 'text-muted-foreground')}>{s}</span></div>)}</div><div className="min-h-80 p-5 md:p-8"><p className="mb-2 text-xs text-muted-foreground">Step {step+1} of 6</p><h2 className="mb-6 font-heading text-xl font-bold">{['Which EV needs care?','What can we help with?','Choose your service centre','Choose an appointment','Tell us what you noticed','Review your request'][step]}</h2>
    {step===0 && <div className="grid gap-3 sm:grid-cols-2">{(data?.vehicles ?? []).map(v=>choice(v.Id,form.vehicle_c===v.Id,()=>set('vehicle_c',v.Id),<><AppIcon name="Car" className="mb-3 h-6 w-6 text-primary"/><p className="font-heading font-bold">{v.make_c} {v.model_c}</p><p className="my-2 text-xs text-muted-foreground">{v.registrationNumber_c}</p><Badge value={v.maintenanceStatus_c}/></>))}</div>}
    {step===1 && <div className="grid gap-3 sm:grid-cols-2">{SERVICE_TYPES.map(s=>choice(s,form.serviceType_c===s,()=>set('serviceType_c',s),<div className="flex items-center gap-3"><AppIcon name="Wrench" className="h-5 w-5 text-primary"/><span className="text-sm font-semibold">{s}</span></div>))}</div>}
    {step===2 && <div className="space-y-3">{(data?.centres ?? []).map(c=>choice(c.Id,form.serviceCentre_c===c.Id,()=>set('serviceCentre_c',c.Id),<><div className="flex justify-between gap-3"><p className="font-semibold">{c.centreName_c}</p><span className="text-xs text-primary">★ {c.rating_c}</span></div><p className="mt-2 text-sm text-muted-foreground">{c.address_c}, {c.city_c}</p><p className="mt-2 text-xs text-muted-foreground">{c.openingHours_c} · {c.availableSlots_c>0 ? `${c.availableSlots_c} capacity slots reported` : 'No capacity reported'}</p></>,c.availableSlots_c<=0))}</div>}
    {step===3 && <div className="space-y-6"><div className="rounded-lg border border-border bg-muted p-4 text-sm text-muted-foreground">Choose your preferred appointment. The centre must confirm availability; reported capacity is not a live time-slot calendar.</div><div className="space-y-2"><Label htmlFor="appointment" className="text-sm">Preferred date and time</Label><input id="appointment" type="datetime-local" required min={new Date().toISOString().slice(0,16)} className={`${control} w-full`} value={form.appointmentDate_c} onChange={e=>set('appointmentDate_c',e.target.value)}/></div><p className="text-xs text-muted-foreground">Opening hours: {selectedCentre?.openingHours_c}</p></div>}
    {step===4 && <div className="space-y-6">{!issueAccess.hidden && <div className="space-y-2"><Label htmlFor="issue">Issue description</Label><Textarea id="issue" disabled={issueAccess.readOnly} value={form.issueDescription_c} onChange={e=>set('issueDescription_c',e.target.value)} className="min-h-32 rounded-lg bg-card" placeholder="When does it happen? What have you noticed?"/></div>}{!photoAccess.hidden && <div className="space-y-2"><Label>Photos (optional)</Label><FilePicker value={form.issuePhotos_c} onChange={v=>set('issuePhotos_c',v)} fieldConfig={ISSUE_CONFIG} maxFiles={5} disabled={photoAccess.readOnly}/><p className="text-xs text-muted-foreground">Up to five images, 10 MB each. If an upload fails, describe the issue above instead.</p></div>}</div>}
    {step===5 && <div className="space-y-3">{[['Vehicle',`${selectedVehicle?.make_c} ${selectedVehicle?.model_c}`,0],['Service',form.serviceType_c,1],['Centre',selectedCentre?.centreName_c,2],['Appointment',date(form.appointmentDate_c,true),3],['Issue',form.issueDescription_c || 'No additional notes',4]].map(([label,value,index])=><div key={label} className="flex items-start justify-between gap-4 rounded-lg border border-border p-4"><div><p className="mb-1 text-xs text-muted-foreground">{label}</p><p className="text-sm font-semibold">{value}</p></div><button type="button" onClick={()=>setStep(index)} className="text-xs text-primary underline hover:no-underline focus-visible:ring-2">Edit</button></div>)}<p className="pt-2 text-xs leading-relaxed text-muted-foreground">Booking status, the official booking ID and progress updates are issued by the service centre. No service progress is generated by this portal.</p></div>}
  </div><div className="flex justify-between gap-3 border-t border-border p-5 md:p-6"><Button variant="outline" disabled={step===0 || saving} className="h-11 px-6" onClick={()=>setStep(s=>s-1)}>Back</Button>{step<5 ? <Button disabled={!valid} className="h-11 px-8 font-semibold" onClick={()=>setStep(s=>s+1)}>Next <AppIcon name="ArrowRight" className="ml-2 h-4 w-4"/></Button> : access.canCreate && <Button disabled={saving} className="h-11 px-6 font-semibold" onClick={confirm}>{saving ? 'Saving…' : 'Confirm booking'}</Button>}</div></Panel></State></div>;
}