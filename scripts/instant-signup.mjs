// Run from the project root. Management credentials stay outside Vite.
import {loadEnv} from 'vite';
import {setTimeout as wait} from 'node:timers/promises';

const ref='wsemflewoqfehlfltxbq';
const origin='https://'+ref+'.supabase.co';
const env=loadEnv('development',process.cwd(),'VITE_');
if(new URL(env.VITE_SUPABASE_URL).origin!==origin)throw Error('Unexpected Supabase project');

async function enabled(){
 const response=await fetch(origin+'/auth/v1/settings',{
  headers:{apikey:env.VITE_SUPABASE_PUBLISHABLE_KEY},signal:AbortSignal.timeout(10000)
 });
 if(!response.ok)throw Error('Auth settings unavailable ('+response.status+')');
 const settings=await response.json();
 if(!settings.external?.email || settings.disable_signup)throw Error('Email signup disabled');
 return settings.mailer_autoconfirm===true;
}

async function main(){
 if(await enabled())return console.log('Instant email signup is enabled.');
 if(!process.argv.includes('--apply')){
  console.log('Email confirmation is required.');
  return;
 }
 const token=process.env.SUPABASE_ACCESS_TOKEN;
 if(!token)throw Error('No management access. Turn off Confirm email at https://supabase.com/dashboard/project/'+ref+'/auth/providers');
 const response=await fetch('https://api.supabase.com/v1/projects/'+ref+'/config/auth',{
  method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify({mailer_autoconfirm:true}),signal:AbortSignal.timeout(15000)
 });
 if(!response.ok)throw Error('Auth update failed ('+response.status+')');
 for(let i=0;i<10;i++){
  await wait(1500);
  if(await enabled())return console.log('Instant email signup verified.');
 }
 throw Error('Update submitted. Instant signup is not yet verified.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1});
