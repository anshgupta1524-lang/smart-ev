import {spawn} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {createServer} from 'vite';
const failures=[];
const servers=[];
async function start(mode){
 const server=await createServer({mode,define:{'import.meta.env.VITE_BROWSER_SUITE':JSON.stringify(String(mode==='fixtures'))},server:{host:'127.0.0.1',port:5190,strictPort:false,open:false},logLevel:'error'});
 servers.push(server);
 await server.listen();
 return server.resolvedUrls.local[0].replace(/\/$/,'');
}
try{
 const env={...process.env,DEMO_URL:await start('fixtures'),PORTAL_URL:process.env.PORTAL_URL||await start('development')};
 for(const file of readdirSync('scripts').filter(f=>/^check-.*\.mjs$/.test(f))){
  console.log(file,process.env.BROWSER_CHANNEL||'msedge');
  const status=await new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,['scripts/'+file],{stdio:'inherit',timeout:120000,env});
   child.on('error',reject);
   child.on('exit',resolve);
  });
  if(status!==0) failures.push(file);
 }
}finally{await Promise.all(servers.map(s=>s.close()))}
if(failures.length)throw Error('Failed checks: '+failures.join(', '));
