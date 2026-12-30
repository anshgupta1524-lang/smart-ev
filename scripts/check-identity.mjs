import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import assert from 'node:assert/strict';
const app=process.env.PORTAL_URL||'http://127.0.0.1:5173';
const project=new URL(parseEnv(readFileSync('.env.local','utf8')).VITE_SUPABASE_URL);
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
try {
 const p=await browser.newPage();
 p.setDefaultTimeout(4500);
 const errors=[];
 p.on('pageerror', e=>errors.push(e.message));
 const user={id:'identity-test',email:'owner@example.invalid',app_metadata:{},user_metadata:{}};
 const token={access_token:'test-token',refresh_token:'test-refresh',expires_in:3600,token_type:'bearer',user};
 let limited=true;
 let immediate=false;
 let profile={role:'owner',active:true};
 const requests=[];
 await p.route(project.origin+'/**',async route=>{
   const req=route.request();
   const path=new URL(req.url()).pathname.split('/').pop();
   requests.push([path,req.method()]);
   if(path==='settings')return route.fulfill({json:{external:{email:true},mailer_autoconfirm:immediate}});
   if(path==='signup' && limited){
     limited=false;
     return route.fulfill({status:429,json:{code:'over_email_send_rate_limit',message:'Email rate limit exceeded'}});
   }
   if(path==='signup'){
     assert.equal(req.postDataJSON().data.full_name,'Test Driver');
     return route.fulfill({json:immediate?token:user});
   }
   if(path==='logout')return route.fulfill({status:204});
   const response={profiles:profile,token,user,recover:{}};
   await route.fulfill({json:response[path]??[]});
 });
 const go=path=>p.goto(app+path,{waitUntil:'domcontentloaded'});
 const click=name=>p.getByRole('button',{name,exact:true}).click();
 const wait=text=>p.getByText(text,{exact:true}).first().waitFor();
 const fill=(name,value)=>p.locator('input[name='+name+']').fill(value);
 await go('/admin/login');
 await p.waitForURL('**/login');
 await wait('Smart EV Login');
 assert.equal(await p.getByText('Admin Login').count(),0);
 assert.equal(await p.locator('a[href="/forgot-password"]').count(),0);
 await go('/signup');
 await wait('Instant signup is unavailable. Contact the administrator.');
 assert.equal(requests.filter(([path])=>path==='signup').length,0);
 immediate=true;
 await go('/signup');
 await fill('full_name','Test Driver');
 await fill('phone','9999999999');
 await fill('email',user.email);
 await fill('password','test-only-123');
 await fill('confirm','test-only-124');
 await click('Sign Up');
 await wait('Passwords do not match.');
 await fill('confirm','test-only-123');
 await click('Sign Up');
 await p.getByRole('alert').filter({hasText:'Email limit reached'}).waitFor();
 assert(await p.locator('form button:disabled').count()===1);
 assert.equal(await p.locator('input[name=email]').inputValue(),user.email);
 await p.locator('form').evaluate(form=>form.requestSubmit());
 assert.equal(requests.filter(([path])=>path==='signup').length,1);
 await go('/signup');
 await fill('full_name','Test Driver');
 await fill('phone','9999999999');
 await fill('email',user.email);
 await fill('password','test-only-123');
 await fill('confirm','test-only-123');
 assert.equal(await p.locator('input[name=phone]').getAttribute('placeholder'),'Mobile Number');
 await click('Sign Up');
 await p.waitForURL('**/owner');
 await click('Logout');
 await wait('Smart EV Login');
 await go('/forgot-password');
 await p.waitForURL('**/login');
 assert.equal(requests.filter(([path])=>path==='recover').length,0);
 await go('/reset-password');
 await wait('Link unavailable');

 await go('/reset-password#access_token=test-token&refresh_token=test-refresh&expires_in=3600&token_type=bearer&type=recovery');
 await wait('Choose a new password').catch(async e=>{console.log(await p.locator('body').innerText(),requests);throw e;});
 await fill('password','test-only-123');
 await fill('confirm','test-only-123');
 await click('Update password');
 await p.waitForURL('**/owner');
 await click('Logout');
 await wait('Smart EV Login');
 await go('/login');
 await fill('email',user.email);
 await fill('password','test-only-123');
 await click('Sign In');
 await p.waitForURL('**/owner');
 await go('/account');
 await fill('current','test-only-123');
 await fill('password','test-only-456');
 await fill('confirm','test-only-456');
 await click('Update password');
 await wait('Password updated.');
 assert(requests.some(([path,method])=>path==='user'&&method==='PUT'));
 for(const path of ['/admin','/admin/users','/admin/vehicles','/admin/requests','/admin/centres','/admin/reports']){
  await go(path);
  await wait('Access denied');
  assert.equal(await p.locator('a[href^="/admin"]').count(),0);
 }
 for(const role of ['admin','centre']){
   profile={role,active:true};
   await p.evaluate(()=>localStorage.clear());
   await go('/login');
   await fill('email',user.email);
   await fill('password','test-only-456');
   await click('Sign In');
   await p.waitForURL('**/'+role);
   if(role==='admin')await wait('Dashboard');
   await go('/vehicles');
   await wait('Access denied');
 }
 profile.active=false;
 await go('/');
 await wait('Account deactivated');
 await click('Logout');
 await wait('Smart EV Login');
 assert.deepEqual(errors,[]);
 console.log('PASS: simulated signup, validation, no reset requests, reset callback, expired link, sign-in, password change, role homes, denied routes, disabled account and logout');
}finally{await browser.close()}
