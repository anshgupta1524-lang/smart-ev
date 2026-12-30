import { Link } from 'react-router-dom';
import AppIcon from '@/components/AppIcon';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { date, idOf, CONDITIONS, PAYMENTS, VEHICLE_STATUS, STAGE_STATUS } from './presentation';

export const control='h-11 rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring transition-[box-shadow] duration-[var(--transition-fast)]';
export function Header({title,subtitle,children}) {
  return <header className="flex flex-wrap items-start justify-between gap-4 pb-6">
    <div><p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">SmartEV / Owner portal</p><h1 className="font-heading text-2xl font-extrabold tracking-tight md:text-3xl">{title}</h1>{subtitle && <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>}</div>
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </header>;
}
export function Panel({children,className,active=false}) {
  return <section className={cn('rounded-lg border border-border bg-card p-5 shadow-[var(--shadow-xs)] md:p-6',active && 'border-l-[3px] border-l-primary',className)}>{children}</section>;
}
export function Badge({value}) {
  const green=[CONDITIONS[0],PAYMENTS[0],VEHICLE_STATUS[2],STAGE_STATUS[0],'Ready For Pickup'];
  const warn=[CONDITIONS[1],PAYMENTS[1],VEHICLE_STATUS[1],'Quality Check'];
  const red=[CONDITIONS[2],PAYMENTS[2],VEHICLE_STATUS[3]];
  return <span className={cn('inline-flex rounded-md border px-2 py-1 text-[11px] font-semibold',
    green.includes(value) ? 'border-success-border bg-success-muted text-success' :
    warn.includes(value) ? 'border-warning-border bg-warning-muted text-warning' :
    red.includes(value) ? 'border-destructive/20 bg-destructive/10 text-destructive' :
    value==='In Progress' || value===VEHICLE_STATUS[0] ? 'border-chart-4/25 bg-chart-4/10 text-chart-4' :
    'border-border bg-muted text-muted-foreground')}>{value || 'Awaiting centre confirmation'}</span>;
}
export function State({loading,error,empty,retry,children,cta='Book a Service',to='/book-service',message='No records yet',icon='Car'}) {
  if (loading) return <div className="grid gap-4 sm:grid-cols-2">{[0,1,2,3].map(n=><Skeleton key={n} className="h-40 rounded-lg bg-muted"/>)}</div>;
  if (error) return <Panel className="text-center"><AppIcon name="CircleAlert" className="mx-auto mb-3 h-8 w-8 text-destructive"/><p className="font-semibold">Unable to load this view</p><p className="my-3 text-sm text-muted-foreground">{error.message || String(error)}</p><Button variant="outline" className="h-10 px-5" onClick={retry}>Try again</Button></Panel>;
  if (empty) return <Panel className="py-12 text-center"><AppIcon name={icon} className="mx-auto mb-4 h-10 w-10 text-muted-foreground"/><p className="mb-5 text-sm text-muted-foreground">{message}</p>{to && <Button asChild className="h-10 px-5 font-semibold"><Link to={to}>{cta}</Link></Button>}</Panel>;
  return children;
}
export function VehicleImage({record,className}) {
  const photo=(record?.vehiclePhoto_c ?? [])[0];
  return <div className={cn('relative overflow-hidden rounded-lg bg-muted',className)}>
    <img src={photo?.url || 'https://images.unsplash.com/photo-1560958089-b8a1929cea89?auto=format&fit=crop&w=1400&q=85'} alt={photo ? `${record?.make_c} ${record?.model_c}` : 'Electric vehicle illustration'} className="h-full w-full object-cover" loading="lazy"/>
    {!photo && <span className="absolute bottom-2 right-2 rounded bg-card/90 px-2 py-1 text-[10px] text-muted-foreground">Illustrative photo</span>}
  </div>;
}
export function Datum({label,children}) {
  return <div><p className="mb-1 text-xs text-muted-foreground">{label}</p><div className="text-sm font-semibold">{children ?? 'Not recorded'}</div></div>;
}
export function Stats({items}) {
  return <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{items.map((x,i)=><Panel key={x.label} className="p-4 md:p-5"><div className="mb-4 flex items-center justify-between"><span className="text-xs text-muted-foreground">{x.label}</span><AppIcon name={x.icon || 'Activity'} className="h-4 w-4 text-muted-foreground"/></div><p className="font-heading text-2xl font-extrabold tabular-nums">{x.value ?? '—'}</p><p className="mt-2 text-[10px] text-muted-foreground">{x.note || 'Recorded service data'}</p></Panel>)}</div>;
}
export function Progress({completed=0}) {
  const value=Math.min(9,Number(completed));
  return <div><div className="mb-2 flex justify-between text-xs"><span className="font-medium">{value} of 9 stages complete</span><span className="text-muted-foreground">{Math.round(value/9*100)}%</span></div><div role="progressbar" aria-valuemin={0} aria-valuemax={9} aria-valuenow={value} aria-label="Completed service stages" className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-[var(--transition-normal)]" style={{width:`${value/9*100}%`}}/></div></div>;
}
export function TabsBar({values,value,onChange}) {
  return <div className="flex max-w-full gap-1 overflow-x-auto rounded-lg border border-border bg-muted p-1">{values.map(x=><button type="button" key={x} onClick={()=>onChange(x)} className={cn('min-h-10 shrink-0 rounded-md px-4 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',value===x ? 'bg-card font-bold text-foreground shadow-[var(--shadow-xs)]' : 'text-muted-foreground hover:bg-card/60')}>{x}</button>)}</div>;
}
export function VehicleSelect({vehicles,value,onChange,all=true}) {
  return <select aria-label="Select vehicle" className={control} value={value || ''} onChange={e=>onChange(e.target.value)}>{all && <option value="">All vehicles</option>}{(vehicles ?? []).map(v=><option key={v.Id} value={v.Id}>{v.make_c} {v.model_c}</option>)}</select>;
}
export function ScheduleItem({record}) {
  return <Panel active={record.isOverdue_c} className="flex flex-wrap items-center justify-between gap-4 p-4 md:p-4"><div><div className="mb-2 flex flex-wrap items-center gap-2"><h3 className="text-sm font-bold">{record.scheduleType_c}</h3><Badge value={record.isCompleted_c ? 'Completed' : record.isOverdue_c ? 'Overdue' : 'Scheduled'}/></div><p className="text-xs text-muted-foreground">{record.vehicle_c?.Name} · {date(record.scheduledDate_c)}</p><p className="mt-2 max-w-xl text-sm text-muted-foreground">{record.notes_c}</p></div>{!record.isCompleted_c && <Button asChild variant="outline" className="h-10 px-4 text-xs"><Link to={`/book-service?vehicle=${idOf(record.vehicle_c)}&schedule=${encodeURIComponent(record.scheduleType_c)}`}>Book maintenance</Link></Button>}</Panel>;
}