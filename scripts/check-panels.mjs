import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
const origin=process.env.DEMO_URL||'http://127.0.0.1:5174';
try{
 const context=await browser.newContext();
 const customer=await context.newPage(),admin=await context.newPage();
 context.setDefaultTimeout(7000);
 const sidebar=p=>p.locator('[data-sidebar="menu"] a').allTextContents();
 await customer.goto(origin+'/tracking');
 await customer.evaluate(()=>{
  const time=new Date().toISOString();
  localStorage.setItem('smartev.workshop.v1',JSON.stringify({
   technicians:[{id:'tech1',name:'Aarav Sharma',centre_id:'central',available:true},{id:'tech2',name:'Er. Priya Verma',centre_id:'central',available:true}],
   vehicles:[{id:'car',name:'Sample EV',registration:'EV123'}],
   service_centres:[{id:'central',name:'SmartEV Central'}],
   service_bookings:[{id:'testbooking',vehicle_id:'car',centre_id:'central',created_at:time,appointment:time,status:'Pending Approval',service:'Battery Inspection'}],
   invoices:[],service_records:[],service_stage_updates:[]
  }));
 });
 await customer.reload();
 await customer.locator('article').waitFor();
 assert.deepEqual(await sidebar(customer),['Dashboard','My Vehicles','Book Service','Track Service','Service History']);
 assert.equal(await customer.locator('a[href^="/admin"]').count(),0);
 await admin.goto(origin+'/login');
 await admin.locator('input[name=email]').fill('admin'+'@example.test');
 await admin.locator('input[name=password]').fill('preview-'+'admin');
 await admin.getByRole('button',{name:'Sign In',exact:true}).click();
 await admin.getByRole('heading',{name:'Dashboard'}).waitFor();
 assert.deepEqual(await sidebar(admin),['Dashboard','Customer Management','Vehicle Management','Service Requests','Service Management','Reports & Analytics']);
 await admin.locator('a[title="Service Management"]').click();
 await admin.getByText('Er. Aarav Sharma',{exact:true}).waitFor();
 await admin.getByText('Er. Priya Verma',{exact:true}).waitFor();
 await admin.locator('a[title="Vehicle Management"]').click();
 await admin.getByText('EV123').waitFor();
 await admin.locator('a[title="Service Requests"]').click();
 await admin.getByRole('button',{name:'Approve',exact:true}).click();
 await customer.locator('article .bar strong').filter({hasText:'Confirmed'}).first().waitFor();
 assert.deepEqual(await admin.locator('select[name=worker] option').allTextContents(),['Select technician','Er. Aarav Sharma','Er. Priya Verma']);
 await customer.goto(origin+'/admin/requests');
 await customer.waitForURL('**/login');
 assert.equal(await customer.locator('article').count(),0);
 console.log('PASS independent sidebars, admin approval, automatic cross-tab tracking and direct URL protection');
}finally{await browser.close()}
