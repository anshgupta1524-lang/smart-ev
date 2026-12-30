import {Mail,LockKeyhole,Eye,EyeOff,UserRound,Phone,ArrowRight} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '@/pages/auth/AuthLayout';
import { client } from './data';

function Field({label,icon:Icon,type='text',...props}){
 const [visible,toggle]=useState(false);
 return <div className="access-input"><Icon size={19}/><input aria-label={label} placeholder={label} required type={visible?'text':type} {...props}/>
 {type==='password' && <button type="button" aria-label={(visible?'Hide ':'Show ')+label} aria-pressed={visible} onClick={()=>toggle(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>}</div>
}
const titles = {
  login:'Smart EV Login', signup:'Create Account', forgot:'Reset Password',
  reset:'Choose a new password', account:'Account settings', inactive:'Account deactivated',
  denied:'Access denied', expired:'Link unavailable'
};
const origin = window.location.origin;
export default function Identity({mode,previewLogin,session,profile,logout,onRecoveryEnd}) {
  const navigate=useNavigate();
  const [error,setError]=useState('');
  const [note,setNote]=useState('');

  const [busy,setBusy]=useState(false);
  const account=mode==='account';
  const signup=mode==='signup';
  const password=account || mode==='reset' || signup;
  const emailForm=signup || mode==='login' || mode==='forgot';
  async function run(action){
    setBusy(true); setNote(''); setError('');
    try{await action();}
    catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  async function request(promise){
    const {data,error}=await promise;
    if(error) throw error;
    return data;
  }
  function submit(event){
    event.preventDefault();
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
        const data=await request(client.auth.signUp({email,password:pass,options:{
          emailRedirectTo:origin+'/login', data:{full_name:input.full_name.trim(),phone:'+91'+input.phone.slice(-10)}
        }}));
        if(data.session)navigate("/",{replace:true});
        else setNote('Check your inbox for a confirmation link, then sign in.');
      }else if(mode==='forgot'){
        await request(client.auth.resetPasswordForEmail(email,{redirectTo:origin+'/reset-password'}));
        setNote('If this email is registered, check your inbox for a reset link.');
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
        {mode==='expired' && <><p>This link is invalid or expired.</p><Link to="/forgot-password">Request a new link</Link></>}
        {account && <><strong>{profile.full_name || session.user.email}</strong><p>{session.user.email} · {profile.role}</p><h2>Change password</h2></>}
        {(emailForm || password) && <form className="grid gap-4" onSubmit={submit}>
          {signup && <>
            <Field label="Full Name" icon={UserRound} name="full_name" autoComplete="name" maxLength={100}/>
            <Field label="Mobile Number" icon={Phone} type="tel" name="phone" pattern="([+]91[ ]?)?[6-9][0-9]{9}" title="10-digit Indian mobile number, optionally prefixed with +91" autoComplete="tel"/>
          </>}
          {emailForm && <Field label={mode==='forgot'?'Registered Email Address':'Email Address'} icon={Mail} name="email" type="email" autoComplete="email"/>}
          {account && <Field label="Current password" icon={LockKeyhole} type="password" name="current" autoComplete="current-password"/>}
          {mode!=='forgot' && <Field label={account||mode==='reset'?'New password':'Password'} icon={LockKeyhole} name="password" type="password" minLength={password?8:1} autoComplete={password?'new-password':'current-password'}/>}
          {mode==='login' && !previewLogin && <Link className="forgot-link" to="/forgot-password">Forgot Password?</Link>}
          {password && <Field label="Confirm Password" icon={LockKeyhole} type="password" name="confirm" autoComplete="new-password"/>}
          <button disabled={busy}>{busy?'Please wait...':signup?'Sign Up':mode==='forgot'?'Send Reset Link':password?'Update password':'Sign In'} <ArrowRight size={18}/></button>
          {mode==='login' && !previewLogin && <Link className="signup-link" to="/signup">Sign Up</Link>}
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
