import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
try{
  const p=await browser.newPage({viewport:{width:375,height:812}});
  p.setDefaultTimeout(6000);
  const base=process.env.DEMO_URL||'http://127.0.0.1:5174';
  const go=path=>p.goto(base+path,{waitUntil:'domcontentloaded'});
  await go('/');
  await p.locator('.board-hero').waitFor();
  await p.evaluate(()=>localStorage.setItem('smartev.workshop.v1',JSON.stringify({
    vehicles:[{id:'car',name:'EV',registration:'DL01AB1234'}],
    service_centres:[{id:'central',name:'Central'}],
    maintenance_schedules:[{id:'old',vehicle_id:'removed',due_date:'2020-01-01',title:'Old reminder'}],
    service_bookings:Array.from({length:25},(_,i)=>({
      id:'reference-'+i,service:'General service',status:'Confirmed',
      created_at:new Date().toISOString(),appointment:'2027-01-05T11:00:00Z',
      vehicle_id:'car',centre_id:'central'
    })),service_records:[],service_stage_updates:[],invoices:[]
  })));
  await go('/tracking');
  const next=p.getByRole('button',{name:'Next',exact:true});
  await next.waitFor();
  assert.equal(await p.locator('article').count(),10);
  await next.focus();
  await p.keyboard.press('Enter');
  await p.getByText(/2 \/ 3 .*25 records/).waitFor();
  await next.click();
  await p.getByText(/3 \/ 3 .*25 records/).waitFor();
  assert.equal(await p.locator('article').count(),5);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.getByRole('searchbox').fill('reference-22');
  await next.waitFor({state:'detached'});
  assert.equal(await p.locator('article').count(),1);
  await go('/missing-route');
  await p.getByRole('heading',{name:/404/}).waitFor();
  await p.getByRole('link',{name:'Go to dashboard'}).click();
  await p.locator('.board-hero').waitFor();
  console.log('PASS orphan reminder, mobile pagination, keyboard, search, 404 recovery');
}finally{await browser.close()}
