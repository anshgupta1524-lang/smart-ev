import { SpendChart, TypesChart } from '@/components/ev/Analytics';
import { SERVICE_TYPES } from '@/components/ev/presentation';

export default function OverviewCharts({bookings,invoices,completed}) {
  const amounts = {};
  const counts = {};
  const month = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',timeZone:'Asia/Kolkata'});
  const year = month.formatToParts(new Date()).find(x=>x.type==='year').value;
  for(const bill of invoices){
    const timestamp=completed.get(bill.booking_id);
    if(!timestamp) continue;
    const parts=Object.fromEntries(month.formatToParts(new Date(timestamp)).map(x=>[x.type,x.value]));
    if(parts.year!==year) continue;
    const key='month'+(Number(parts.month)-1);
    const series=amounts[bill.currency||'INR']??={};
    series[key]=(series[key]||0)+Number(bill.amount);
  }
  for(const booking of bookings){
    const index=SERVICE_TYPES.indexOf(booking.service);
    const key='type'+(index<0 ? SERVICE_TYPES.length-1 : index);
    counts[key]=(counts[key]||0)+1;
  }
  return <div className="mb-6 grid gap-4 xl:grid-cols-2">
    {Object.keys(amounts).length?Object.entries(amounts).map(([code,values])=><SpendChart key={code} code={code} values={values}/>):<SpendChart values={{}}/>}<TypesChart values={counts}/>
  </div>;
}
