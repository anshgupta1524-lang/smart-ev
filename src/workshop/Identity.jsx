import {Mail,LockKeyhole,Eye,EyeOff,UserRound,Phone,ArrowRight} from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '@/pages/auth/AuthLayout';
import { client, instantSignupAvailable } from './data';

function Field({label,icon:Icon,type='text',showLabel=false,...props}){
 const id=useId();
 const [visible,toggle]=useState(false);
 return <div className="access-field">
 {showLabel && <label htmlFor={id}>{label}</label>}
 <div className="access-input"><Icon size={19} aria-hidden="true"/><input id={id} aria-label={showLabel?undefined:label} placeholder={showLabel?(type==='email'?'Enter your email':'Enter your password'):label} required type={visible?'text':type} {...props}/>
 {type==='password' && <button type="button" aria-label={(visible?'Hide ':'Show ')+label} aria-controls={id} onClick={()=>toggle(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>}</div></div>
}
const titles = {
  login:'Smart EV Login', signup:'Create Account',
  reset:'Choose a new password', account:'Account settings', inactive:'Account deactivated',
  denied:'Access denied', expired:'Link unavailable'
};

export default function Identity({mode,previewLogin,session,profile,logout,onRecoveryEnd}) {
  const navigate=useNavigate();
  const [error,setError]=useState('');
  const [note,setNote]=useState('');

  const [busy,setBusy]=useState(false);
  const [retryAt,setRetryAt]=useState(0);
  const [now,setNow]=useState(Date.now);
  const remaining=Math.max(0,Math.ceil((retryAt-now)/1000));
  useEffect(()=>{
    if(!retryAt)return;
    const timer=setInterval(()=>{
      const time=Date.now();
      setNow(time);
      if(time>=retryAt)setRetryAt(0);
    },1000);
    return ()=>clearInterval(timer);
  },[retryAt]);
  function pauseEmail(){
    const time=Date.now();
    setNow(time);
    setRetryAt(time+60000);
  }
  const account=mode==='account';
  const signup=mode==='signup';
  const [availability,setAvailability]=useState('checking');
  useEffect(()=>{
    if(!signup)return;
    const controller=new AbortController();
    instantSignupAvailable(controller.signal).then(ok=>setAvailability(ok?'ready':'paused'))
      .catch(()=>{if(!controller.signal.aborted)setAvailability('failed')});
    return ()=>controller.abort();
  },[signup]);
  const password=account || mode==='reset' || signup;
  const emailForm=signup || mode==='login';
  async function run(action){
    setBusy(true); setNote(''); setError('');
    try{await action();}
    catch(e){
      if(e.code==='over_email_send_rate_limit'||/email rate limit exceeded/i.test(e.message)){
        pauseEmail();
        setError('Email limit reached. Please try again later.');
      }else if(e.status===429){
        pauseEmail();
        setError('Too many requests. Please wait before trying again.');
      }else setError(e.code==='invalid_credentials'?'Incorrect email or password. Please try again.':e.message);
    }
    finally{setBusy(false);}
  }
  async function request(promise){
    const {data,error}=await promise;
    if(error) throw error;
    return data;
  }
  function submit(event){
    event.preventDefault();
    if(busy || retryAt>Date.now())return;
    const form=event.currentTarget;
    const input=Object.fromEntries(new FormData(form));
    const email=input.email?.trim();
    const pass=input.password;
    run(async()=>{
      if(password && pass!==input.confirm)throw Error('Passwords do not match.');
      if(mode==='login'){
        if(previewLogin)return previewLogin(email,pass);
        await request(client.auth.signInWithPassword({email,password:pass}));
        navigate("/",{replace:true});
      }else if(signup){
        if(!input.full_name.trim())throw Error('Enter your name.');
        if(!await instantSignupAvailable())throw Error('Instant signup is unavailable. Contact the administrator.');
        const data=await request(client.auth.signUp({email,password:pass,options:{
          data:{full_name:input.full_name.trim(),phone:'+91'+input.phone.slice(-10)}
        }}));
        if(data.session)navigate("/",{replace:true});
        else throw Error('Unable to sign in automatically. Contact the administrator.');
      }else{
        if(account)await request(client.auth.signInWithPassword({email:session.user.email,password:input.current}));
        await request(client.auth.updateUser({password:pass}));
        onRecoveryEnd?.();
        setNote('Password updated.');
        if(!account) navigate('/',{replace:true});
      }
      form.reset();
    });
  }
  return <AuthLayout title={titles[mode]} mode={mode}>
    <div className="workshop">
      <section className="panel">
        {mode==='inactive' && <p>Access is disabled. Contact your administrator to restore it.</p>}
        {mode==='denied' && <p>Your account cannot open this page.</p>}
        {mode==='expired' && <><p>This link is invalid or expired.</p></>}
        {account && <><strong>{profile.full_name || session.user.email}</strong><p>{session.user.email} · {profile.role}</p><h2>Change password</h2></>}
        {signup && availability!=='ready' && <p role="status">{availability==='checking'?'Checking signup availability...':availability==='paused'?'Instant signup is unavailable. Contact the administrator.':'Cannot check signup availability. Please reload.'}</p>}
        {(emailForm || password) && (!signup || availability==='ready') && <form className="grid gap-4" onSubmit={submit}>
          {signup && <>
            <Field label="Full Name" icon={UserRound} name="full_name" autoComplete="name" maxLength={100}/>
            <Field label="Mobile Number" icon={Phone} type="tel" name="phone" pattern="([+]91[ ]?)?[6-9][0-9]{9}" title="10-digit Indian mobile number, optionally prefixed with +91" autoComplete="tel"/>
          </>}
          {emailForm && <Field showLabel={mode==='login'} label="Email Address" icon={Mail} name="email" type="email" autoCapitalize="none" autoComplete={mode==='login'?'username':'email'}/>}
          {account && <Field label="Current password" icon={LockKeyhole} type="password" name="current" autoComplete="current-password"/>}
          <Field showLabel={mode==='login'} label={account||mode==='reset'?'New password':'Password'} icon={LockKeyhole} name="password" type="password" minLength={password?8:1} autoComplete={password?'new-password':'current-password'}/>
          {password && <Field label="Confirm Password" icon={LockKeyhole} type="password" name="confirm" autoComplete="new-password"/>}
          <button disabled={busy||remaining>0}>{busy?'Please wait...':remaining?'Wait '+remaining+'s':signup?'Sign Up':password?'Update password':'Sign In'} <ArrowRight size={18}/></button>
          {mode==='login' && !previewLogin && <p className="signup-prompt">New to Smart EV? <Link to="/signup">Sign Up</Link></p>}
        </form>}
        {note && <p role="status">{note}</p>}
        {error && <p role="alert">{error}</p>}
        {account && profile.role==='owner' && <button disabled={busy} className="quiet" onClick={()=>{
          if(confirm('Disable your account? Only an administrator can restore access.'))run(async()=>{
            await request(client.rpc('ev_deactivate'));
            await request(client.auth.signOut({scope:'local'}));
          });
        }}>Deactivate account</button>}
        {!session && mode!=='login' && <Link to="/login">Back to sign in</Link>}
        {session && !['inactive','reset'].includes(mode) && <Link to="/">Back to dashboard</Link>}
        {logout}
      </section>
    </div>
  </AuthLayout>;
}
