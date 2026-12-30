import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(6000);
 const origin=process.env.DEMO_URL||'http://127.0.0.1:5174';
 await page.goto(origin+'/vehicles',{waitUntil:'domcontentloaded'});
 await page.evaluate(()=>{
   const now=new Date().toISOString();
   const jobs=['INR','GBP'].map((currency,index)=>({id:'booking'+index,vehicle_id:'vehicle',centre_id:'test'+index,currency,appointment:now,created_at:now,service:'Battery Inspection',status:'Completed'}));
   localStorage.setItem('smartev.workshop.v1',JSON.stringify({
     vehicles:[{id:'vehicle',name:'Tata Nexon EV',registration:'DL01AB1234'}],
     service_centres:jobs.map(b=>({id:b.centre_id,name:b.currency+' Service',currency:b.currency})),
     service_bookings:jobs,service_records:jobs.map(b=>({booking_id:b.id,completed_at:now})),service_stage_updates:[],
     invoices:jobs.map((b,i)=>({booking_id:b.id,invoice_no:23+i,currency:b.currency,amount:i?10:118,paid:!!i,tax_rate:i?0:18,tax_amount:i?0:18,discount:i?0:10})),
     invoice_items:Array.from({length:30},(_,i)=>({booking_id:'booking0',quantity:1,unit_price:i===29?81:1,description:'पुर्जा · Battery inspection part '+(i+1)+' — long invoice example'}))
   }));
 });
 await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
 await page.locator('.board-hero').waitFor();
 assert.equal(await page.locator('a[href^="/invoices"]').count(),0);
 await page.getByRole('button',{name:/Total invoiced.*₹118.00.*£10.00/}).waitFor();
 await page.getByRole('button',{name:/Unpaid balance.*₹118.00/}).click();
 await page.getByText(/GST .*18%.*₹18.00/).waitFor();
 await page.waitForURL('**/tracking?status=unpaid');
 await page.locator('article').nth(1).waitFor({state:'detached'});
 await page.evaluate(()=>{window.print=()=>{window.target=document.querySelector('article.printing');};});
 await page.getByRole('button',{name:'Print / Save PDF'}).click();
 await page.evaluate(()=>window.target.classList.add('printing'));
 await page.emulateMedia({media:'print'});
 assert.match(await page.locator('article.printing').innerText(),/पुर्जा/);
 const pdf=await page.pdf({format:'A4'});
 const count=(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length;
 assert(count>=2);
 console.log('PASS: separate INR/GBP totals, unpaid filter, GST and '+count+' page print rendering');
}finally{await browser.close()}
