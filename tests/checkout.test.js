import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';

test('test checkout only trusts verified gateway records and assigned roles',async()=>{
 const code=await readFile('supabase/functions/checkout/index.ts','utf8');
 const tables={profiles:{active:true,role:'owner'},service_bookings:{owner_id:'a'},invoices:{currency:'INR',amount:118,paid:false},checkout_orders:null};
 const calls=[];
 const db={
  auth:{getUser:async()=>({data:{user:{id:'a'}}})},
  from(name){return {select(){return this;},eq(){return this;},single(){return {data:tables[name]};},maybeSingle(){return this.single();},insert(v){tables[name]=v;return {};}};},
  rpc(name,args){calls.push([name,args]);return {};}
 };
 const payment={id:'pay_test',order_id:'order_test',currency:'INR',status:'captured',amount:11800,amount_refunded:0};
 const api=async(url,opts)=>{
  assert(url.startsWith('https://api.razorpay.com/v1/'));
  if(url.endsWith('/orders')){
   assert.equal(JSON.parse(opts.body).amount,11800);
   return Response.json({id:'order_test'});
  }
  if(url.endsWith('/refund'))return Response.json({payment_id:payment.id,amount:11800,currency:'INR',status:'processed'});
  return Response.json(url.endsWith('/payments')?{items:[payment]}:payment);
 };
 let handler;
 const env={RAZORPAY_KEY_ID:'rzp_test_fake',RAZORPAY_KEY_SECRET:'fixture',PORTAL_ORIGIN:'http://localhost'};
 const source=stripTypeScriptTypes(code.replace(/^import .*;/,''));
 Function('Deno','createClient','fetch',source)({env:{get:key=>env[key]},serve:fn=>{handler=fn;}},()=>db,api);
 const request=action=>handler(new Request('http://localhost',{method:'POST',headers:{authorization:'Bearer fixture'},body:JSON.stringify({action,booking:'b',amount:1})}));
 tables.service_bookings.owner_id='other';
 assert.equal((await request('start')).status,403);
 tables.service_bookings.owner_id='a';
 assert.equal((await (await request('start')).json()).amount,11800);
 payment.amount=900;
 assert.equal((await (await request('verify')).json()).paid,false);
 assert.equal(calls.length,0);
 payment.amount=11800;
 assert.equal((await (await request('verify')).json()).paid,true);
 assert.equal(calls[0][0],'ev_capture');
 tables.invoices.paid=true;
 tables.checkout_orders.payment_id='pay_test';
 assert.equal((await request('refund')).status,403);
 tables.profiles.role='admin';
 assert.equal((await (await request('refund')).json()).refunded,true);
 assert.deepEqual(calls.slice(1).map(x=>x[1].processed),[false,true]);
});
