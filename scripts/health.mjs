import assert from 'node:assert/strict';
const base=new URL(process.argv[2]||'http://127.0.0.1:4173');
const local=['localhost','127.0.0.1'].includes(base.hostname);
assert(local||base.protocol==='https:','Use HTTPS for hosted checks');
async function get(path,type){
  const r=await fetch(new URL(path,base),{signal:AbortSignal.timeout(12000)});
  assert.equal(r.status,200,path);
  assert.equal(new URL(r.url).origin,base.origin);
  assert.match(r.headers.get('content-type')||'',type);
  if(!local && type.test('text/html'))assert.equal(r.headers.get('x-frame-options'),'DENY');
  return r.text();
}
const html=await get('/',/text\/html/);
assert.match(html,/<title>SmartEV<\/title>/);
for(const path of ['/login','/reset-password','/tracking','/invoices','/admin/reports']){
  assert.equal(await get(path,/text\/html/),html,path);
}
const entry=html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
assert(entry);
const js=await get(entry,/javascript/);
assert(js.includes('sb_publishable_')&&!js.includes('sb_secret_'),'Unexpected release configuration');
await get('/smartev.svg',/image\/svg/);
console.log('PASS SmartEV entry, assets and five deep links on',base.origin);

