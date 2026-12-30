import {createClient} from 'npm:@supabase/supabase-js@2';

const env=(key:string)=>Deno.env.get(key)??'';
const headers={'Access-Control-Allow-Origin':env('PORTAL_ORIGIN'),'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
const reply=(body:object,status=200)=>Response.json(body,{status,headers});
const key=env('RAZORPAY_KEY_ID');
const secret=env('RAZORPAY_KEY_SECRET');
async function api(path:string,body?:object){
  const r=await fetch('https://api.razorpay.com/v1/'+path,{
    method:body?'POST':'GET',headers:{Authorization:'Basic '+btoa(key+':'+secret),'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined
  });
  if(!r.ok)throw Error('Gateway unavailable');
  return r.json();
}
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{headers});
  if(req.method!=='POST'||!key.startsWith('rzp_test_')||!secret||!env('PORTAL_ORIGIN'))return reply({error:'Test checkout disabled'},403);
  try{
    const token=req.headers.get('Authorization')?.replace(/^Bearer /,'');
    if(!token)return reply({error:'Sign in first'},401);
    const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user}}=await db.auth.getUser(token);
    if(!user)return reply({error:'Invalid session'},401);
    const {booking,action}=await req.json();
    const {data:profile}=await db.from('profiles').select('role,active').eq('id',user.id).single();
    const {data:job}=await db.from('service_bookings').select('owner_id').eq('id',booking).single();
    const refund=action==='refund'||action==='refund-status';
    if(!profile?.active || (refund?profile.role!=='admin':profile.role!=='owner'||job?.owner_id!==user.id))return reply({error:'Access denied'},403);
    const {data:invoice}=await db.from('invoices').select('amount,currency,paid').eq('booking_id',booking).single();
    if(!invoice||invoice.currency!=='INR')return reply({error:'INR invoice required'},400);
    if(invoice.paid&&!refund)return reply({paid:true});
    const amount=Math.round(Number(invoice.amount)*100);
    const {data:existing,error}=await db.from('checkout_orders').select('*').eq('booking_id',booking).maybeSingle();
    if(error)throw error;
    if(refund){
      if(!existing?.payment_id||!invoice.paid||amount!==existing.amount_paise)return reply({error:'No test settlement'},409);
      const payment=existing.payment_id;
      const path='payments/'+encodeURIComponent(payment);
      const record=async(processed:boolean)=>{
        const result=await db.rpc('ev_refund',{job:booking,actor:user.id,provider_payment:payment,processed});
        if(result.error)throw result.error;
      };
      const current=await api(path);
      if(current.order_id!==existing.order_id||current.id!==payment||current.amount!==amount||current.currency!=='INR')throw Error('Mismatch');
      if(current.status==='refunded'&&current.amount_refunded===amount){
        await record(true);
        return reply({refunded:true});
      }
      if(action==='refund'){
        if(current.status!=='captured'||current.amount_refunded!==0)throw Error('Payment unavailable');
        await record(false);
        const result=await api(path+'/refund',{amount,speed:'normal',receipt:booking});
        if(result.payment_id!==payment || result.amount!==amount || result.currency!=='INR')throw Error('Refund mismatch');
        if(result.status==='processed'){
          await record(true);
          return reply({refunded:true});
        }
      }
      return reply({refunded:false});
    }
    if(action==='verify' && existing){
      // Fetch directly from the gateway using the order saved on the server.
      const response=await api('orders/'+encodeURIComponent(existing.order_id)+'/payments');
      const captured=response.items.find((v:any)=>v.order_id===existing.order_id&&v.status==='captured'&&v.currency==='INR'&&v.amount===amount&&!v.amount_refunded);
      if(!captured)return reply({paid:false});
      const {error}=await db.rpc('ev_capture',{provider_order:existing.order_id,provider_payment:captured.id,paise:amount});
      if(error)throw error;
      return reply({paid:true});
    }
    if(action!=='start')return reply({paid:false});
    if(existing)return reply({key,amount,order_id:existing.order_id});
    const order=await api('orders',{amount,currency:'INR',receipt:booking});
    const saved=await db.from('checkout_orders').insert({booking_id:booking,order_id:order.id,amount_paise:amount});
    if(saved.error)throw saved.error;
    return reply({key,amount,order_id:order.id});
  }catch{return reply({error:'Unable to reconcile checkout. Refresh and retry.'},409);}
});
