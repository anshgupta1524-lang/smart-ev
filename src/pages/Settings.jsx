import { useState,useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import ThemeToggle from '@/components/ThemeToggle';
import { toast } from 'sonner';
import { Header,Panel,State,Datum,VehicleSelect,TabsBar,control } from '@/components/ev/Primitives';
import { FIELDS,read,THEMES } from '@/components/ev/domain';
import { cn } from '@/lib/utils';
export const route={path:'/settings',layout:'owner',access:'authenticated'};
export const nav={icon:'Settings',label:'Settings',order:100,profiles:null};
const preferences=[
 ['notifyBookingConfirmed_c','Booking confirmations','When the centre confirms your appointment.'],
 ['notifyServiceUpdate_c','Service progress','When a technician posts a service-stage update.'],
 ['notifyMaintenanceDue_c','Maintenance reminders','When a recorded maintenance date is approaching.'],
 ['notifyReadyForPickup_c','Ready for pickup','When the centre marks your EV ready.'],
];
const keys=['preferredTheme_c','defaultVehicleId_c',...preferences.map(x=>x[0])];
export default function Settings(){
  const user=useSelector(s=>s.user.user);
  const userId=user?.userId ?? user?.Id;
  const [tab,setTab]=useState('Profile');
  const [form,setForm]=useState({});
  const [saving,setSaving]=useState(false);
  const {data:prefs,loading,error,run:refetchPrefs}=useFetch(async()=>{
    const r=await sdk.admin.fetch('user',{pagingInfo:{limit:1,offset:0},fields:keys.map(Name=>({field:{Name}})),where:[{FieldName:'Id',Operator:'EqualTo',Values:[userId],Include:true}]});
    if(r.success===false)throw new Error(r.message || 'Unable to load preferences');
    return r.data?.[0] ?? {};
  },[userId]);
  const {data:vehicles,loading:vehiclesLoading,error:vehiclesError,run:refetchVehicles}=useFetch(()=>read(sdk.table('vehicles_c').select(FIELDS.vehicles_c).orderBy('make_c').page(1,100)),[]);
  useEffect(()=>{if(prefs)setForm(prefs);},[prefs]);
  async function save(payload){
    setSaving(true);
    try{
      const r=await sdk.admin.update('user',{Id:userId,...payload});
      if(r.messages?.length){toast.error(r.messages[0]);console.error(`User preferences update failed: ${r.messages.join('; ')}`);}
      if(r.success===false || (Array.isArray(r.data) && !r.data.length))return;
      if(r.partial)toast.warning('Some preferences were saved');else toast.success('Preferences saved');
      refetchPrefs();
    }catch(e){toast.error(e.message || 'Preferences could not be saved');console.error(`User preferences update failed: ${e.message || String(e)}`);}finally{setSaving(false);}
  }
  const tabs=['Profile','My Vehicles','Notifications','Appearance','Security'];
  return <div><Header title="Settings" subtitle="Manage your profile, vehicles and preferences."/><div className="grid gap-6 md:grid-cols-[200px_1fr]"><nav className="hidden space-y-1 md:block">{tabs.map(t=><button type="button" key={t} onClick={()=>setTab(t)} className={cn('min-h-11 w-full rounded-lg border-l-[3px] border-transparent px-4 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',tab===t ? 'border-l-primary bg-secondary font-bold' : 'text-muted-foreground')}>{t}</button>)}</nav><div><div className="mb-5 md:hidden"><TabsBar values={tabs} value={tab} onChange={setTab}/></div><State loading={loading} error={error} retry={refetchPrefs}><Panel><h2 className="mb-6 font-heading text-xl font-bold">{tab}</h2>
    {tab==='Profile' && <div className="space-y-6"><div className="grid gap-6 sm:grid-cols-2"><Datum label="Name">{user?.Name || `${user?.firstName ?? ''} ${user?.lastName ?? ''}`}</Datum><Datum label="Email">{user?.Email || user?.emailAddress || user?.email}</Datum></div><p className="rounded-lg bg-muted p-4 text-sm leading-relaxed text-muted-foreground">Your name and email are managed by your secure account. This portal does not change your sign-in identity.</p><Button asChild variant="outline" className="h-11 px-5"><Link to="/change-password">Manage password</Link></Button></div>}
    {tab==='My Vehicles' && <State loading={vehiclesLoading} error={vehiclesError} retry={refetchVehicles} empty={!vehicles?.rows?.length} cta="Add vehicle" to="/vehicles?add=1" message="Register your first EV."><div className="space-y-3">{(vehicles?.rows ?? []).map(v=><Link key={v.Id} to={`/vehicles/${v.Id}`} className="flex min-h-16 items-center justify-between rounded-lg border border-border p-4 text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"><span className="font-semibold">{v.make_c} {v.model_c}</span><span className="text-xs text-muted-foreground">{v.registrationNumber_c} →</span></Link>)}<Button asChild className="mt-4 h-11"><Link to="/vehicles?add=1">Add vehicle</Link></Button></div></State>}
    {tab==='Notifications' && <div className="space-y-4">{preferences.map(([key,title,description])=><div key={key} className="flex min-h-20 items-center justify-between gap-4 rounded-lg border border-border p-4"><div><label htmlFor={key} className="text-sm font-semibold">{title}</label><p className="mt-2 text-xs text-muted-foreground">{description}</p></div><Switch id={key} disabled={saving} checked={!!prefs?.[key]} onCheckedChange={value=>save({[key]:value})}/></div>)}</div>}
    {tab==='Appearance' && <div className="space-y-6"><div className="space-y-2"><p className="text-sm font-semibold">Display theme</p><p className="text-xs text-muted-foreground">Change the theme on this device.</p><ThemeToggle className="justify-start"/></div><div className="space-y-2"><label htmlFor="preferredTheme" className="text-sm font-semibold">Saved theme preference</label><select id="preferredTheme" className={`${control} w-full`} value={form.preferredTheme_c || THEMES[2]} onChange={e=>setForm(f=>({...f,preferredTheme_c:e.target.value}))}>{THEMES.map(t=><option key={t}>{t}</option>)}</select></div><div className="space-y-2"><p className="text-sm font-semibold">Default vehicle for bookings</p><VehicleSelect vehicles={vehicles?.rows} value={form.defaultVehicleId_c} onChange={value=>setForm(f=>({...f,defaultVehicleId_c:value}))}/></div><Button disabled={saving} className="h-11 px-6" onClick={()=>save({preferredTheme_c:form.preferredTheme_c || THEMES[2],defaultVehicleId_c:form.defaultVehicleId_c || ''})}>{saving ? 'Saving…' : 'Save preferences'}</Button></div>}
    {tab==='Security' && <div className="space-y-5"><p className="text-sm leading-relaxed text-muted-foreground">Password changes use the platform's secure account flow. Your current session is authenticated; device-session details are not available in this portal.</p><Button asChild className="h-11 px-6"><Link to="/change-password">Change password</Link></Button><div className="rounded-lg border border-border bg-muted p-4"><h3 className="text-sm font-semibold">Protect your account</h3><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Use a unique password and sign out on shared devices. You can sign out from the account menu.</p></div></div>}
  </Panel></State></div></div></div>;
}