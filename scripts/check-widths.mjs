import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {pages} from '../src/workshop/routes.js';
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
try{
 const p=await browser.newPage();
 p.setDefaultTimeout(6500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(process.env.DEMO_URL||'http://127.0.0.1:5174',{waitUntil:'domcontentloaded'});
 await p.locator('.board-hero').waitFor();
 const views=pages.filter(x=>!x.admin&&!x.staff);
 for(const {to,label} of views){
   await p.evaluate(path=>{history.pushState({},'',path);dispatchEvent(new PopStateEvent('popstate'))},to);
   await p.getByRole('heading',{name:({'/':'Dashboard','/vehicles':'My Vehicles','/book-service':'Book Service','/tracking':'Track Service','/history':'Service History'})[to]||label,exact:true,level:1}).waitFor();
   for(const width of [320,390,768,1280]){
     await p.setViewportSize({width,height:812});
     await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
     const extra=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
     if(extra>0)errors.push([to,width,extra]);
   }
 }
 assert.deepEqual(errors,[]);
 console.log('PASS',views.length,'owner screens at 320, 390, 768 and 1280px');
}finally{await browser.close()}
