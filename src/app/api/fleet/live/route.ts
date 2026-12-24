import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import prisma from '@/lib/prisma';

type LatestPosition={assetId:string;latitude:unknown;longitude:unknown;estimated:boolean;observedAt:Date};
type LatestTelemetry={assetId:string;batteryPercent:number|null;lockState:string;signal:number|null;charging:boolean|null;speedKmh:number|null;observedAt:Date};

export const GET=withRoles(['super_admin','operations_admin'],async(request)=>{
 try{
  const page=Math.max(1,Math.min(100000,Number(request.nextUrl.searchParams.get('page'))||1)),size=Math.max(1,Math.min(100,Number(request.nextUrl.searchParams.get('size'))||30));
  const area=request.nextUrl.searchParams.get('area')||undefined,ride=request.nextUrl.searchParams.get('ride'),fault=request.nextUrl.searchParams.get('fault');
  const rideAssets=ride==='riding'||ride==='idle'?await prisma.fleetTrip.findMany({where:{endedAt:null},distinct:['assetId'],select:{assetId:true}}):[],faultAssets=fault==='open'||fault==='clear'?await prisma.$queryRaw<{assetId:string}[]>`SELECT DISTINCT "assetId" FROM "vehicle_maintenance_cases" WHERE "status" NOT IN ('resolved','closed')`:[];
  const filters:Record<string,unknown>[]=[];
  if(ride==='riding')filters.push({id:{in:rideAssets.map(trip=>trip.assetId)}});else if(ride==='idle')filters.push({id:{notIn:rideAssets.map(trip=>trip.assetId)}});
  if(fault==='open')filters.push({id:{in:faultAssets.map(item=>item.assetId)}});else if(fault==='clear')filters.push({id:{notIn:faultAssets.map(item=>item.assetId)}});
  const where={...(area?{operatingArea:area}:{}),...(filters.length?{AND:filters}:{})};
  const [assets,total]=await Promise.all([prisma.vehicleAsset.findMany({where,orderBy:{serialNumber:'asc'},skip:(page-1)*size,take:size,include:{bike:{select:{name:true}}}}),prisma.vehicleAsset.count({where})]);
  const [positions,telemetry,trips,faults]=await Promise.all([
   prisma.$queryRaw<LatestPosition[]>`SELECT DISTINCT ON ("assetId") "assetId","latitude","longitude","estimated","observedAt" FROM "vehicle_positions" ORDER BY "assetId","observedAt" DESC`,
   prisma.$queryRaw<LatestTelemetry[]>`SELECT DISTINCT ON ("assetId") "assetId","batteryPercent","lockState","signal","charging","speedKmh","observedAt" FROM "vehicle_telemetry" ORDER BY "assetId","observedAt" DESC`,
   prisma.fleetTrip.findMany({where:{endedAt:null},select:{assetId:true}}),
   prisma.$queryRaw<{assetId:string;count:bigint}[]>`SELECT "assetId",COUNT(*)::bigint AS "count" FROM "vehicle_maintenance_cases" WHERE "status" NOT IN ('resolved','closed') GROUP BY "assetId"`
  ]);
  const byPosition=new Map(positions.map(value=>[value.assetId,value]));
  const byTelemetry=new Map(telemetry.map(value=>[value.assetId,value]));
  const activeTripIds=new Set(trips.map(trip=>trip.assetId)),faultCount=new Map(faults.map(item=>[item.assetId,Number(item.count)]));
  const now=Date.now();
  const age=(date:Date)=>Math.max(0,Math.floor((now-date.getTime())/1000));
  return NextResponse.json({success:true,data:assets.map(asset=>{
   const position=byPosition.get(asset.id),status=byTelemetry.get(asset.id);
   return {id:asset.id,serialNumber:asset.serialNumber,operatingArea:asset.operatingArea,bike:{name:asset.bike.name},status:asset.status,activeTrip:activeTripIds.has(asset.id),faultCount:faultCount.get(asset.id)||0,
    position:position?{latitude:Number(position.latitude),longitude:Number(position.longitude),estimated:position.estimated,ageSeconds:age(position.observedAt),observedAt:position.observedAt}:null,
    telemetry:status?{batteryPercent:status.batteryPercent,lockState:status.lockState,speedKmh:status.speedKmh,signal:status.signal,charging:status.charging,ageSeconds:age(status.observedAt),observedAt:status.observedAt}:null};
  }),page,size,total});
 }catch{return NextResponse.json({success:false,error:'Live Ride telemetry is unavailable',code:'FLEET_TELEMETRY_UNAVAILABLE'},{status:503})}
});
