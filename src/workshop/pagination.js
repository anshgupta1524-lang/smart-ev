// Read bounded, consistently ordered PostgREST ranges, including servers with low row caps.
export async function readPages(query,size=250){
  const rows=[];
  let total=null;
  for(;;){
    const {data,error,count}=await query().range(rows.length,rows.length+size-1);
    if(error)throw Object.assign(new Error(error.message),{code:error.code});
    if(!Array.isArray(data))throw Error('Expected a list of records.');
    if(total===null)total=count;
    rows.push(...data);
    if(!data.length || (total!=null ? rows.length>=total : data.length<size))return rows;
  }
}
