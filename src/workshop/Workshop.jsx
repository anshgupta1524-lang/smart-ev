import Checkout from './Checkout';
import {money} from './billing';
import {Review} from './Aftercare';
import {JobDetails} from './Centre';
import Identity from './Identity';
import { useLocation, useNavigate, Navigate, Link } from 'react-router-dom';
import PortalShell from '@/layouts/PortalShell';
import { pages, navigation } from './routes';
import { useEffect, useState, useRef } from 'react';
import { Zap, RefreshCw, Bell } from 'lucide-react';
import { client, inviteToken, demo, incomplete, load } from './data';
import './workshop.css';
import './ev-design.css';
import './boards.css';
import './panels.css';
import ServiceViews from './ServiceViews';

const date = value => new Date(value).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const fields = form => Object.fromEntries(new FormData(form));
import { BookingFlow, Tracking } from './BookingFlow';

export default function Workshop(){
  const {pathname,search}=useLocation();
  const chosen=new URLSearchParams(search).get("vehicle");
  const [recovery,setRecovery]=useState(false);
  const [session,setSession]=useState(null);
  const [initializing,setInitializing]=useState(!!client);
  const navigate=useNavigate();
  const [role,setRole]=useState(()=>{
    const saved=demo && sessionStorage.getItem('ev.demoRole');
    return ['admin','centre'].includes(saved)?saved:'owner';
  });
  const [centre,setCentre]=useState('central');
  const [data,setData]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const version=useRef(0);
  const identity=useRef(null);
  const changeSession = next => {
    version.current++;
    setInitializing(false);
    const nextId=next?.user.id ?? null;
    if(identity.current!==nextId){
      setData(null);
      setNotice(nextId ? '' : 'Session ended. Sign in again to continue.');
      setError('');
      identity.current=nextId;
    }
    setSession(next);
  };
  useEffect(()=>{
    if(!client) return;
    const {data:{subscription}}=client.auth.onAuthStateChange((event,s)=>{
      if(event==='PASSWORD_RECOVERY'||(inviteToken && s?.access_token===inviteToken && window.location.pathname==='/reset-password' && s.user.invited_at))setRecovery(true);
      if(!s){setRecovery(false);if(event==='SIGNED_OUT')setError('');}
      changeSession(s);
    });
    // A recovery email can reopen the same path with only a new fragment.
    function handleAuthFragment(){
      const fragment=new URLSearchParams(window.location.hash.slice(1));
      if(fragment.has('access_token') && ['recovery','signup','invite'].includes(fragment.get('type'))){
        window.location.reload();
      }
    }
    window.addEventListener('hashchange',handleAuthFragment);
    return ()=>{
      window.removeEventListener('hashchange',handleAuthFragment);
      subscription.unsubscribe();
    };
  },[]);
  async function refresh(){
    if(incomplete || (client && (!session || recovery))) return;
    const request=++version.current;
    try{
      const result=await load(role,centre);
      if(request===version.current){setData(result);setError('');}
    }catch(e){if(request===version.current){setData(null);setError(e.message);}}
  }
  useEffect(()=>{
    refresh();
    let pending;
    let channel;
    if(client && session && !recovery){
      channel=client.channel('service-'+session.user.id);
      for(const table of ['service_bookings','service_stage_updates','service_slots','notifications']){
        channel.on('postgres_changes',{event:'*',schema:'public',table},()=>{
          clearTimeout(pending);
          pending=setTimeout(refresh,300);
        });
      }
      channel.subscribe();
    }
    const sync=e=>{if(e.type==='storage' && e.key!=='smartev.workshop.v1')return;refresh()};
    if(demo)window.addEventListener('storage',sync);
    window.addEventListener('focus',sync);
    const timer=setInterval(()=>{if(!document.hidden) refresh();},30000);
    return ()=>{window.removeEventListener('storage',sync);window.removeEventListener('focus',sync);clearInterval(timer);clearTimeout(pending);if(channel)client.removeChannel(channel);version.current++;};
  },[session,role,centre,recovery,pathname]);
  async function run(action,message){
    setBusy(true);setError('');setNotice('');
    try{await action();if(message && message!=='Signed out')await refresh();if(message) setNotice(message);}
    catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  const submit=(action,message)=>event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const input=fields(form);
    const button=event.nativeEvent.submitter?.value;
    run(async()=>{await action(input,button);form.reset();},message);
  };
  const jobs=[...(data?.service_bookings??[])].sort((a,b)=>b.created_at.localeCompare(a.created_at));
  const owner=data?.role==='owner';
  const staff=data?.role==='centre';
  const navItems=pages.filter(p=>(!p.owner || owner) && (!p.staff || staff) && (!p.admin || data?.role==='admin'));
  const homes={owner:'/owner',centre:'/centre',admin:'/admin'};
  const home=homes[data?.role];
  const overview=pathname==='/' || pathname===home;
  const page=navItems.find(p=>p.to===(overview?'/':pathname));
  useEffect(()=>{
    if(!notice)return;
    const timer=setTimeout(()=>setNotice(''),5000);
    return ()=>clearTimeout(timer);
  },[notice]);
  const alerts=(error||notice) && <div className="portal-toast">
    <p role={error?'alert':'status'}>{error||notice}</p>
    <button className="quiet" aria-label="Dismiss message" onClick={()=>{setError('');setNotice('');}}>&times;</button>
  </div>;
  if(!pages.some(p=>p.to===pathname) && ![...Object.values(homes),'/account','/admin/login','/login','/signup','/owner/login','/owner/signup','/forgot-password','/reset-password','/workshop'].includes(pathname)){
    return <main className="workshop mx-auto max-w-lg p-6"><section className="panel"><h1>404 - Page not found</h1><p>Check the address or return to your SmartEV dashboard.</p><Link to="/">Go to dashboard</Link></section></main>;
  }
  if(['/owner/login','/admin/login'].includes(pathname))return <Navigate replace to="/login"/>;
  if(import.meta.env.DEV && demo && pathname==='/login')return <Identity mode="login" previewLogin={(email,password)=>{
    const next=['owner','admin','centre'].find(r=>email===r+'@example.test' && password==='preview-'+r);
    if(!next)throw Error('Invalid preview credentials.');
    sessionStorage.setItem('ev.demoRole',next);
    setData(null);setRole(next);setNotice('');navigate(homes[next],{replace:true});
  }}/>;
  const signOut=demo?<button onClick={()=>{sessionStorage.removeItem('ev.demoRole');window.location.replace('/login')}}>Logout</button>:session && <button className="text-sm font-medium whitespace-nowrap" onClick={()=>run(async()=>{
    const {error}=await client.auth.signOut();if(error)throw error;navigate("/login",{replace:true});
  },'Signed out')}>Logout</button>;
  if(client && !initializing){
    if(!session){
      const modes={'/signup':'signup','/owner/signup':'signup','/forgot-password':'forgot','/reset-password':'expired'};
      const mode=modes[pathname] || 'login';
      return <>{alerts}<Identity key={pathname} mode={mode}/></>;
    }
    if(recovery)return <Identity mode="reset" session={session} logout={signOut} onRecoveryEnd={()=>setRecovery(false)}/>;
    if(data?.active===false)return <Identity mode="inactive" session={session} logout={signOut}/>;
    if(data && ['/account','/reset-password'].includes(pathname))return <Identity mode="account" profile={data} session={session} logout={signOut}/>;
    if(data && ['/', '/admin/login','/login','/signup','/owner/login','/owner/signup','/forgot-password','/workshop'].includes(pathname))return <Navigate replace to={home}/>;
    if(data && !page)return <Identity mode="denied" session={session} logout={signOut}/>;
  }
  if(!data) return <main className="workshop mx-auto max-w-lg p-6">
    <header><strong className="flex items-center gap-2"><Zap color="#15803d"/>SmartEV</strong>{signOut}</header>
    {(initializing || session && !error) && <section role="status" className="grid gap-4 motion-safe:animate-pulse"><span>Loading your portal...</span><div className="h-24 rounded-xl bg-muted"/><div className="h-44 rounded-xl bg-muted"/></section>}
    {error && (session || !client) && <button onClick={refresh}>Try again</button>}
    {incomplete && <p role="alert">Configure both Supabase URL and publishable key, then restart Vite.</p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}

  </main>;
  if(!page) return <Navigate replace to={pathname.startsWith('/admin')?'/login':'/'}/>;
  const {primary,extra}=navigation(data.role,navItems,client||!owner?home:'/');
  const refreshButton=<button type="button" className="quiet" aria-label="Refresh" onClick={refresh}><RefreshCw size={16}/></button>;
  return <PortalShell admin={data.role==='admin'} logout={signOut} counts={{'/notifications':data.notifications?.filter(n=>!n.is_read).length??0}} homeRoute={primary[0].to} navItems={primary} actions={<>
    {owner && <Link to="/notifications" aria-label="View notifications"><Bell size={18}/></Link>}
    <details className="ev-account" key={pathname}>
      <summary aria-label="Account menu" className="ev-user"><b>{(data.full_name||data.role)[0].toUpperCase()}</b><span>{data.full_name||session?.user.email||data.role}</span></summary>
      <nav aria-label="Account options">
        {client && <Link to="/account">Account settings</Link>}
        {extra.map(x=><Link key={x.to} title={x.label} to={x.to}>{x.label}</Link>)}
      </nav>
    </details>
  </>}>
    <div className="workshop">
    {alerts}
    {data.adminUpgradeRequired && <p role="alert">Apply Supabase migration 012 to enable administrator service updates and vehicle ownership details.</p>}
    {data.settings?.announcement && <p className="rounded-lg bg-secondary p-3">{data.settings.announcement}</p>}
    {notice==="Booking requested" && <Link to="/tracking">View bookings</Link>}
    <fieldset disabled={busy}>
      <div className="bar">
        <h1>{overview ? (staff?'Workshop queue':'Dashboard') : (primary.find(x=>x.to===pathname)?.label || page.label)}</h1>
        {refreshButton}
      </div>
      {owner && <p className="page-intro">{{Overview:'Welcome back! Manage your vehicles, services and history in one place.',Vehicles:'Manage your registered electric vehicles.','Book a service':'Schedule your EV service in four simple steps.',Bookings:'Track your service booking in real time from start to finish.','Service history':'View your past services, invoices and feedback.'}[page.label]}</p>}
      {demo && staff && <select aria-label="Demo centre" value={centre} onChange={e=>{setData(null);setCentre(e.target.value);}}>
        {data.service_centres.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select>}
      {data.blocked?<p>This demo owner is blocked. Contact support to restore access.</p>:<ServiceViews key={[pathname,session?.user.id,data.role,data.centre_id||centre].join(':')} data={data} jobs={jobs} run={run}
        forms={owner && pathname==='/book-service' && <BookingFlow data={data} chosen={chosen} run={run}/> }>
      {b=>{
        const v=data.vehicles.find(x=>x.id===b.vehicle_id);
        const c=data.service_centres.find(x=>x.id===b.centre_id);
        const invoice=data.invoices.find(i=>i.booking_id===b.id);
        return <article className="panel" id={"job-"+b.id} key={b.id}>
          <div className="bar"><h2>{v?.name} · {v?.registration}</h2><strong>{b.status}</strong></div>
          <p>#{b.id.slice(0,8).toUpperCase()} · {b.service} · {c?.name} · {date(b.appointment)} IST</p>
          {data.role==='admin' && <p>Customer: {data.directory.find(p=>p.id===(b.owner_id||v?.owner_id||'owner'))?.full_name || b.owner_id || 'Unavailable'}</p>}
          {owner && pathname==='/tracking' && <div className="track-facts">
            <span>Booking ID<b>{b.id.slice(0,8).toUpperCase()}</b></span><span>Vehicle<b>{v?.name}</b></span>
            <span>Technician<b>{b.technician||'Unassigned'}</b></span><span>Estimated Cost<b>{b.estimate==null?'Pending':money(b.estimate,b.currency)}</b></span>
          </div>}
          <Review {...{data,b,run}}/>
          <JobDetails {...{data,b,invoice,run}}/>
          <Tracking b={b} data={data} run={run} centre={centre}/>
          {(owner||data.role==='admin') && invoice && <Checkout {...{invoice,run}} admin={!owner} online={data.payments.some(p=>p.booking_id===b.id && p.provider_reference?.startsWith('pay_'))}/>}
          {invoice && <div className="bar"><strong>Invoice · {money(invoice.amount,invoice.currency)} · {invoice.refund_status==='refunded'?'Refunded':invoice.refund_status==='pending'?'Refund pending':invoice.paid?'Paid':'Pending payment'}</strong>
            <button className="quiet" onClick={e=>{
              const el=e.currentTarget.closest('article');
              el.classList.add('printing');try{window.print();}finally{el.classList.remove('printing');}
            }}>Print / Save PDF</button></div>}
        </article>;
      }}
      </ServiceViews>}
    </fieldset>
    </div>
  </PortalShell>;
}
