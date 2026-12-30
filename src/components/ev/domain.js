import { sdk } from '@/services/sdk';
import { toast } from 'sonner';
export * from './presentation';
import { date, SERVICE_TYPES } from './presentation';
export async function read(q) {
  const r = await q.fetch();
  if (!r.success) throw new Error(r.message || 'Unable to load records');
  return { rows:r.data ?? [], total:r.total ?? 0, hasMore:!!r.hasMore };
}
export const bucket = (id,field='Id',fn='count',where) => ({ id,fields:[{field,fn,alias:'count'}],...(where ? {where} : {}) });
export async function metrics(table,buckets) {
  const r=await sdk.table(table).select([{field:'Id'}]).aggregate(buckets).limit(1).fetch();
  if (!r.success) throw new Error(r.message || 'Unable to load totals');
  return Object.fromEntries(buckets.map(x=>{
    const b=r.aggregators?.find(a=>a.id===x.id);
    return [x.id,b?.data?.count ?? b?.count ?? b?.value ?? 0];
  }));
}
export async function write(table,action,payload) {
  try {
    const r=await sdk.table(table)[action](payload);
    if (r.messages.length) {
      toast.error(r.messages[0]);
      console.error(`${table} ${action} failed: ${r.messages.join('; ')}`);
    }
    if (!r.data.length) return null;
    if (r.partial) toast.warning(`Saved ${r.data.length} of ${r.results.length}`);
    else toast.success(action==='remove' ? 'Deleted' : 'Saved');
    return r.data;
  } catch(e) {
    toast.error(e.message || 'Changes could not be saved');
    console.error(`${table} ${action} failed: ${e.message || String(e)}`);
    return null;
  }
}
export function download(name,content,type='text/plain') {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a'); a.href=url; a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function pdf(name,lines) {
  const clean=s=>String(s).replace(/[^\x20-\x7e]/g,' ').replace(/([\\()])/g,'\\$1');
  const wrapped=lines.flatMap(s=>String(s).match(/.{1,88}/g) ?? ['']).slice(0,48);
  const stream=`BT /F1 11 Tf 46 794 Td 15 TL ${wrapped.map((s,i)=>`${i ? 'T* ' : ''}(${clean(s)}) Tj`).join('\n')} ET`;
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let out='%PDF-1.4\n'; const offsets=[0];
  objects.forEach((o,i)=>{ offsets.push(out.length); out+=`${i+1} 0 obj\n${o}\nendobj\n`; });
  const start=out.length;
  out+=`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(n=>`${String(n).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  download(`${name}.pdf`,out,'application/pdf');
}
export function invoicePDF(r) {
  pdf(r.invoiceNumber_c || r.Name,[
    'SmartEV | Digital invoice','Your EV. Your Care. Your Control.','',
    `Invoice: ${r.invoiceNumber_c || r.Name}`,`Vehicle: ${r.vehicle_c?.Name ?? 'Not recorded'}`,
    `Service date: ${date(r.serviceDate_c)}`,`Booking: ${r.booking_c?.Name ?? 'Not linked'}`,
    `Payment status: ${r.paymentStatus_c ?? 'Not recorded'}`,'',
    `Service charges: GBP ${Number(r.serviceCharges_c ?? 0).toFixed(2)}`,
    `Labour charges: GBP ${Number(r.labourCharges_c ?? 0).toFixed(2)}`,
    `Spare parts: GBP ${Number(r.sparePartsCharges_c ?? 0).toFixed(2)}`,
    `Tax: GBP ${Number(r.taxAmount_c ?? 0).toFixed(2)}`,
    `TOTAL: GBP ${Number(r.totalAmount_c ?? 0).toFixed(2)}`,'',
    'Generated from the recorded service invoice. Demo records are sample data.',
  ]);
}
export const scheduleService = type => ({
  'General Service':SERVICE_TYPES[0],'Battery Inspection':SERVICE_TYPES[1],
  'Brake Service':SERVICE_TYPES[3],'Tyre Rotation':SERVICE_TYPES[4],'Software Update':SERVICE_TYPES[6],
}[type] ?? SERVICE_TYPES[0]);