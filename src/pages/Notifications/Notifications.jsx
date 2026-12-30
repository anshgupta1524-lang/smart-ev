import { useState,useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { useProfile } from '@/hooks/useProfile';
import { getTableAccess } from '@/services/userPermissions';
import { Button } from '@/components/ui/button';
import AppIcon from '@/components/AppIcon';
import { Header,State,TabsBar,Badge,control } from '@/components/ev/Primitives';
import { FIELDS,read,write,metrics,bucket,relative } from '@/components/ev/domain';
import { cn } from '@/lib/utils';
const {eq,and,or,contains}=sdk.filters;
export const route={path:'/notifications',layout:'owner',access:'authenticated'};
export const nav={icon:'Bell',label:'Notifications',order:80,profiles:null,count:{table:'notifications_c',where:eq('isRead_c',false)}};
export default function Notifications(){
  const {profile}=useProfile();
  const canUpdate=getTableAccess(profile,'notifications_c').canUpdate;
  const navigate=useNavigate();
  const [tab,setTab]=useState('All');
  const [search,setSearch]=useState('');
  const [limit,setLimit]=useState(25);
  const [saving,setSaving]=useState(false);
  const filters=[];
  if(tab!=='All')filters.push(eq('isRead_c',tab==='Read'));
  if(search)filters.push(or(contains('message_c',search),contains('Name',search)));
  const {data,loading,error,run:refetchNotifications}=useFetch(()=>{
    let q=sdk.table('notifications_c').select(FIELDS.notifications_c);
    if(filters.length)q=q.where(and(...filters));
    return read(q.orderByDesc('notifiedAt_c').page(1,limit));
  },[tab,search,limit]);
  const {data:counts,run:refetchCounts}=useFetch(()=>metrics('notifications_c',[bucket('unread','Id','count',eq('isRead_c',false))]),[]);
  useEffect(()=>{const timer=setInterval(()=>{if(document.visibilityState==='visible'){refetchNotifications();refetchCounts();}},30000);return ()=>clearInterval(timer);},[refetchNotifications,refetchCounts]);
  async function open(record){
    if(!record.isRead_c && canUpdate){
      const r=await write('notifications_c','update',{Id:record.Id,isRead_c:true});
      if(!r)return;
      refetchNotifications();refetchCounts();
    }
    if(record.relatedBooking_c?.Id)navigate(`/tracking/${record.relatedBooking_c.Id}`);
  }
  async function markVisible(){
    if(!canUpdate || tab==='Read')return;
    setSaving(true);
    try{
      const r=await read(sdk.table('notifications_c').select(['Name','isRead_c']).where(and(eq('isRead_c',false),...(search ? [or(contains('message_c',search),contains('Name',search))] : []))).orderByDesc('notifiedAt_c').page(1,limit));
      if(r.rows.length){const saved=await write('notifications_c','update',r.rows.map(n=>({Id:n.Id,isRead_c:true})));if(saved){refetchNotifications();refetchCounts();}}
    }catch(e){console.error(`Mark notifications read failed: ${e.message}`);setActionError(e.message);}finally{setSaving(false);}
  }
  const [actionError,setActionError]=useState('');
  const group=r=>{
    const day=new Date(r.notifiedAt_c).toDateString(),now=new Date();
    if(day===now.toDateString())return 'Today';
    if(day===new Date(Date.now()-86400000).toDateString())return 'Yesterday';
    return new Date(r.notifiedAt_c)>new Date(Date.now()-7*86400000) ? 'Earlier this week' : 'Older';
  };
  return <div><Header title="Notifications" subtitle={`${counts?.unread ?? '—'} unread updates · service-centre messages`}>{canUpdate && <Button variant="outline" disabled={saving || tab==='Read'} onClick={markVisible} className="h-11 px-5 text-xs">{saving ? 'Saving…' : 'Mark visible as read'}</Button>}</Header>{actionError && <p className="mb-4 text-sm text-destructive">{actionError}</p>}<div className="mb-6 flex flex-wrap gap-3"><TabsBar values={['All','Unread','Read']} value={tab} onChange={v=>{setTab(v);setLimit(25);}}/><input aria-label="Search notification messages" className={`${control} min-w-48 flex-1`} placeholder="Search messages" value={search} onChange={e=>{setSearch(e.target.value);setLimit(25);}}/></div><State loading={loading} error={error} retry={refetchNotifications} empty={!data?.rows?.length} message="You're all caught up in this view." icon="Bell" to={null}><div className="space-y-3">{(data?.rows ?? []).map((r,i)=>{const label=group(r),previous=i>0 ? group(data.rows[i-1]) : null;return <div key={r.Id}>{label!==previous && <h2 className="mb-3 mt-6 text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</h2>}<button type="button" onClick={()=>open(r)} className={cn('flex min-h-24 w-full items-start gap-4 rounded-lg border border-border border-l-[3px] border-l-transparent p-5 text-left transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',r.isRead_c ? 'bg-muted/50' : 'border-l-primary bg-card')}><AppIcon name="Bell" className="mt-1 h-5 w-5 shrink-0 text-primary"/><div className="min-w-0 flex-1"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><Badge value={r.notificationType_c}/><span className="text-[10px] text-muted-foreground">{relative(r.notifiedAt_c)}</span></div><h3 className={cn('text-sm',!r.isRead_c && 'font-bold')}>{r.Name}</h3><p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{r.message_c}</p></div>{!r.isRead_c && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread"/>}</button></div>;})}</div>{data?.hasMore && <Button variant="outline" className="mt-6 h-11 px-5" onClick={()=>setLimit(n=>n+25)}>Load more notifications</Button>}</State></div>;
}