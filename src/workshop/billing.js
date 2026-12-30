export function money(value,code='INR'){
  return new Intl.NumberFormat(code==='INR'?'en-IN':'en-GB',{style:'currency',currency:code}).format(Number(value));
}
export function totals(rows){
  const groups=new Map();
  for(const r of rows){
    const code=r.currency||'INR';
    groups.set(code,(groups.get(code)||0)+Math.round(Number(r.amount)*100));
  }
  return [...groups].map(([code,n])=>money(n/100,code)).join(' · ')||'—';
}
export function includedTax(amount,rate){
  const cents=Math.round(amount*100);
  const basis=Math.round(rate*100);
  return Math.round(cents*basis/(10000+basis))/100;
}
