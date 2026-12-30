import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { Button } from '@/components/ui/button';
import { SpendChart } from '@/components/ev/Analytics';
import { Header,Stats,Panel,State,TabsBar,Badge,control } from '@/components/ev/Primitives';
import { FIELDS,read,metrics,bucket,MONTHS,PAYMENTS,money,date,invoicePDF } from '@/components/ev/domain';
const {eq,and,or,contains,isIn,between}=sdk.filters;
export const route={path:'/invoices',layout:'owner',access:'authenticated'};
export const nav={icon:'Receipt',label:'Bills & Invoices',order:70,profiles:null};
function InvoiceCard({record}){
  const [expanded,setExpanded]=useState(false);
  return <Panel><div className="flex items-start justify-between gap-3"><div><p className="font-mono text-xs text-muted-foreground">{record.invoiceNumber_c}</p><h2 className="mt-3 font-heading text-lg font-bold">{record.vehicle_c?.Name}</h2><p className="mt-1 text-xs text-muted-foreground">{date(record.serviceDate_c)} · {record.booking_c?.Name || 'Historic service'}</p></div><Badge value={record.paymentStatus_c}/></div><p className="my-6 font-heading text-3xl font-extrabold tabular-nums">{money(record.totalAmount_c)}</p><div className="flex gap-2"><Button className="h-11 flex-1 text-xs font-semibold" onClick={()=>invoicePDF(record)}>Download PDF</Button><Button variant="outline" className="h-11 text-xs" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded ? 'Hide costs' : 'Cost breakdown'}</Button></div>{expanded && <div className="mt-5 space-y-3 border-t border-border pt-5">{[['Service charges','serviceCharges_c'],['Labour','labourCharges_c'],['Spare parts','sparePartsCharges_c'],['Tax','taxAmount_c']].map(([label,key])=><div key={key} className="flex justify-between text-sm"><span className="text-muted-foreground">{label}</span><span>{money(record[key])}</span></div>)}</div>}</Panel>;
}
export default function Invoices(){
  const [params]=useSearchParams();
  const vehicle=params.get('vehicle') || '';
  const [tab,setTab]=useState('All');
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const year=new Date().getFullYear();
  const scope=f=>vehicle ? (f ? and(eq('vehicle_c',vehicle),f) : eq('vehicle_c',vehicle)) : f;
  const {data,loading,error,run:refetchInvoices}=useFetch(async()=>{
    const filters=[];
    if(vehicle)filters.push(eq('vehicle_c',vehicle));
    if(tab!=='All') filters.push(eq('paymentStatus_c',tab));
    if(search){
      const cars=await read(sdk.table('vehicles_c').select(['Name']).where(contains('Name',search)).page(1,100));
      filters.push(or(contains('invoiceNumber_c',search),isIn('vehicle_c',cars.rows.map(c=>c.Id))));
    }
    let q=sdk.table('invoices_c').select(FIELDS.invoices_c);
    if(filters.length)q=q.where(and(...filters));
    return read(q.orderByDesc('serviceDate_c').page(page,12));
  },[tab,search,page,vehicle]);
  const {data:stats,error:statsError,run:refetchStats}=useFetch(()=>metrics('invoices_c',[
    bucket('total','Id','count',scope()),bucket('paid','totalAmount_c','sum',scope(eq('paymentStatus_c',PAYMENTS[0]))),
    bucket('outstanding','totalAmount_c','sum',scope(isIn('paymentStatus_c',PAYMENTS.slice(1)))),
    bucket('overdue','totalAmount_c','sum',scope(eq('paymentStatus_c',PAYMENTS[2]))),
    ...MONTHS.map((m,i)=>bucket(`month${i}`,'totalAmount_c','sum',scope(and(eq('invoiceMonth_c',m),between('serviceDate_c',`${year}-01-01`,`${year}-12-31`))))),
    ...[year,year-1,year-2].map(y=>bucket(`year${y}`,'totalAmount_c','sum',scope(between('serviceDate_c',`${y}-01-01`,`${y}-12-31`)))),
  ]),[vehicle,year]);
  return <div><Header title="Bills & Invoices" subtitle="Every charge, clearly accounted for."/>{statsError ? <State error={statsError} retry={refetchStats}/> : <><Stats items={[{label:'Invoices',value:stats?.total,icon:'Receipt'},{label:'Total paid',value:money(stats?.paid),icon:'CircleCheck'},{label:'Outstanding balance',value:money(stats?.outstanding),icon:'Clock'}]}/><SpendChart values={stats}/></>}<div className="my-6 flex flex-wrap gap-3"><TabsBar values={['All',...PAYMENTS]} value={tab} onChange={v=>{setTab(v);setPage(1);}}/><input aria-label="Search invoices" className={`${control} min-w-48 flex-1`} value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Invoice number or vehicle"/></div>{tab===PAYMENTS[1] && Number(stats?.overdue)>0 && <div className="mb-5 rounded-lg border border-warning-border bg-warning-muted p-4 text-sm text-warning">You also have {money(stats.overdue)} in overdue invoices. Contact your service centre to arrange payment.</div>}<State loading={loading} error={error} retry={refetchInvoices} empty={!data?.rows?.length} message="No invoices match this view." icon="Receipt" to={null}><div className="grid gap-5 lg:grid-cols-2">{(data?.rows ?? []).map(r=><InvoiceCard key={r.Id} record={r}/>)}</div></State><div className="my-6 flex justify-end gap-2"><Button variant="outline" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button><Button variant="outline" disabled={!data?.hasMore} onClick={()=>setPage(p=>p+1)}>Next</Button></div><details className="rounded-lg border border-border bg-card p-5"><summary className="cursor-pointer text-sm font-semibold hover:text-primary focus-visible:ring-2">Annual maintenance expenditure</summary><div className="mt-5 space-y-3">{[year,year-1,year-2].map(y=><div key={y} className="flex justify-between text-sm"><span className="text-muted-foreground">{y}</span><span className="font-bold">{money(stats?.[`year${y}`])}</span></div>)}</div></details></div>;
}