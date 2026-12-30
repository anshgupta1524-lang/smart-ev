import {client} from './data';
let loading;
function checkoutScript(){
  if(!loading)loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://checkout.razorpay.com/v1/checkout.js';
    script.onload=resolve;
    script.onerror=()=>{loading=null;reject(Error('Checkout failed to load.'));};
    document.head.appendChild(script);
  });
  return loading;
}
export default function Checkout({invoice,run,admin,online}){
  if(!client || import.meta.env.VITE_TEST_CHECKOUT!=='true' || invoice.currency!=='INR' || (admin?(!online||!invoice.paid||invoice.refund_status==='refunded'):invoice.paid))return null;
  async function request(action){
    const {data,error}=await client.functions.invoke('checkout',{body:{action,booking:invoice.booking_id}});
    if(error || !data)throw Error('Checkout unavailable. Verify the test gateway setup.');
    return data;
  }
  function verify(){
    run(async()=>{
      if(!(await request('verify')).paid)throw Error('No captured payment yet. Check the status again before paying.');
    },'Payment verified');
  }
  async function start(){
    await checkoutScript();
    const order=await request('start');
    if(order.paid)return verify();
    if(!order.key?.startsWith('rzp_test_'))throw Error('Only test checkout is enabled.');
    new window.Razorpay({...order,name:'SmartEV · Test',currency:'INR',handler:verify}).open();
  }
  if(admin)return <div className="bar">
    {!invoice.refund_status && <button onClick={()=>{
      if(confirm('Request a full Razorpay TEST refund?'))run(()=>request('refund'),'Test refund requested. Check the invoice status.');
    }}>Request test refund</button>}
    <button className="quiet" onClick={()=>run(()=>request('refund-status'),'Refund status checked')}>Check refund status</button>
  </div>;
  return <div className="bar">
    <button onClick={()=>run(start)}>Razorpay test checkout</button>
    <button className="quiet" onClick={verify}>Check payment status</button>
    <small>Starting online checkout reserves this invoice for online payment.</small>
  </div>;
}
