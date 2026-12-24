import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {fleetRoles,invalid} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';

export const GET=withRoles(fleetRoles,async request=>{
 const fromValue=request.nextUrl.searchParams.get('from'),toValue=request.nextUrl.searchParams.get('to');
 const today=new Date(),from=fromValue?new Date(fromValue+'T00:00:00Z'):new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()-6)),to=toValue?new Date(toValue+'T23:59:59.999Z'):today;
 if(!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||from>to||to.getTime()-from.getTime()>366*86400000)return invalid('Choose a date range of one year or less');
 const assetId=request.nextUrl.searchParams.get('assetId')||undefined,area=request.nextUrl.searchParams.get('area')||undefined;
 if(area&&area.length>80)return invalid('Invalid operating area');
 const areaAssets=area?await prisma.vehicleAsset.findMany({where:{operatingArea:area},select:{id:true}}):[];
 const assetWhere=assetId?{assetId}:area?{assetId:{in:areaAssets.map(asset=>asset.id)}}:{};
 try{
  const [assets,trips,commands,swaps,battery,telemetryCount]=await Promise.all([
   prisma.vehicleAsset.count({where:{status:'active',...(assetId?{id:assetId}:area?{operatingArea:area}:{})}}),
   prisma.fleetTrip.findMany({where:{...assetWhere,source:'omni_gateway',startedAt:{gte:from,lte:to}},select:{startedAt:true,endedAt:true,distanceKm:true}}),
   prisma.vehicleCommand.findMany({where:{...assetWhere,requestedAt:{gte:from,lte:to}},select:{requestedAt:true,status:true}}),
   assetId||area?Promise.resolve([] as {createdAt:Date;amountKobo:number;status:string;paymentStatus:string}[]):prisma.$queryRaw<{createdAt:Date;amountKobo:number;status:string;paymentStatus:string}[]>`SELECT "createdAt","amountKobo","status","paymentStatus" FROM "swap_purchases" WHERE "createdAt">=${from} AND "createdAt"<=${to}`,
   prisma.vehicleTelemetry.aggregate({where:{...assetWhere,observedAt:{gte:from,lte:to},batteryPercent:{not:null}},_avg:{batteryPercent:true}}),
   prisma.vehicleTelemetry.count({where:{...assetWhere,observedAt:{gte:from,lte:to}}}),
  ]);
  const days=[];for(let cursor=Date.UTC(from.getUTCFullYear(),from.getUTCMonth(),from.getUTCDate());cursor<=to.getTime();cursor+=86400000){
   const day=new Date(cursor).toISOString().slice(0,10),same=(date:Date)=>date.toISOString().slice(0,10)===day;
   const completed=trips.filter(trip=>trip.endedAt&&same(trip.startedAt));
   const paid=swaps.filter(swap=>same(swap.createdAt)&&swap.status==='completed'&&['paid','success','succeeded'].includes(swap.paymentStatus));
   const dayCommands=commands.filter(command=>same(command.requestedAt));
   days.push({day,rides:completed.length,distanceKm:completed.reduce((sum,trip)=>sum+(trip.distanceKm??0),0),swaps:paid.length,revenueKobo:paid.reduce((sum,swap)=>sum+swap.amountKobo,0),commands:dayCommands.length,commandsApplied:dayCommands.filter(command=>command.status==='applied').length});
  }
  const completedTrips=trips.filter(trip=>trip.endedAt);
  const capacityHours=assets*Math.max(1,(to.getTime()-from.getTime())/3600000);
  const utilizationPercent=completedTrips.length&&capacityHours?Math.min(100,100*completedTrips.reduce((sum,trip)=>sum+(trip.endedAt!.getTime()-trip.startedAt.getTime())/3600000,0)/capacityHours):null;
  return NextResponse.json({data:{days:area||assetId?days.map(day=>({...day,swaps:null,revenueKobo:null})):days,summary:{activeBikes:assets,utilizationPercent,rides:days.reduce((sum,day)=>sum+day.rides,0),distanceKm:days.reduce((sum,day)=>sum+day.distanceKm,0),swaps:area||assetId?null:days.reduce((sum,day)=>sum+day.swaps,0),revenueKobo:area||assetId?null:days.reduce((sum,day)=>sum+day.revenueKobo,0),commands:commands.length,commandsApplied:commands.filter(command=>command.status==='applied').length,averageBatteryPercent:battery._avg.batteryPercent,telemetrySamples:telemetryCount},definitions:{rides:'Trips ingested from the verified OMNI gateway with an end time; rider-entered sessions are excluded until reconciled',distanceKm:'Sum of reported completed trip distance',swaps:'Completed purchases with a paid payment status',revenueKobo:'Gross value of paid, completed swaps in kobo',commandsApplied:'Device-confirmed applied commands',averageBatteryPercent:'Mean of all reported battery samples in the selected period',availability:'Unavailable until a verified uptime series is collected',utilization:'Estimated completed trip hours divided by current active bike hours; historic fleet changes are not reflected. Unavailable until trips are connected',area:'Swap revenue is unavailable under a bike area filter because purchases do not carry an operating area'}}});
 }catch{return NextResponse.json({error:'Fleet reporting unavailable'},{status:503})}
});
