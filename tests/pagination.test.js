import test from 'node:test';
import assert from 'node:assert/strict';
import {readPages} from '../src/workshop/pagination.js';

test('server cap below requested range preserves every row in order',async()=>{
  const rows=Array.from({length:701},(_,i)=>i);
  const result=await readPages(()=>({range:(start,end)=>({
    data:rows.slice(start,Math.min(start+97,end+1)),count:rows.length
  })}));
  assert.deepEqual(result,rows);
});
test('failed second range rejects instead of displaying partial totals',async()=>{
  await assert.rejects(readPages(()=>({range:start=>start
    ? {error:{message:'Disconnected'}} : {data:[1],count:2}})),/Disconnected/);
});
