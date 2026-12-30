import { sdk } from '@/services/sdk';
import { useFetch } from '@/hooks/useFetch';
import { metrics,bucket,STAGE_STATUS } from './domain';
import { Progress } from './Primitives';
const { eq,and }=sdk.filters;
export default function BookingProgress({id}) {
  const {data,loading,error,run:refetchProgress}=useFetch(()=>metrics('serviceStageUpdates_c',[bucket('complete','Id','count',and(eq('booking_c',id),eq('stageStatus_c',STAGE_STATUS[0])))]),[id]);
  if (error) return <button type="button" onClick={refetchProgress} className="text-xs text-destructive underline focus-visible:ring-2 focus-visible:ring-ring">Progress unavailable · Retry</button>;
  if (loading) return <div className="h-8 animate-pulse rounded bg-muted"/>;
  return <Progress completed={data?.complete}/>;
}