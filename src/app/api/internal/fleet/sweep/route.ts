import {timingSafeEqual} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import prisma from '@/lib/prisma';
import {fleetThresholds,upsertFleetAlert,resolveFleetAlert,fleetEvent} from '@/lib/fleet-operations';

function authorized(request:NextRequest){
 const expected=process.env.FLEET_SWEEP_SECRET;
 const provided=request.headers.get('authorization')?.replace(/^Bearer /,'')||'';
 return !!expected&&expected.length>=32&&provided.length===expected.length&&timingSafeEqual(Buffer.from(provided),Buffer.from(expected));
}

export async function POST(request:NextRequest){
 if(!authorized(request))return NextResponse.json({error:'Unauthorized'},{status:401});
 try{
  const now=Date.now();
  const assets=await prisma.vehicleAsset.findMany({where:{status:'active'},select:{id:true,serialNumber:true,telemetry:{orderBy:{observedAt:'desc'},take:1,select:{observedAt:true}}}});
  for(const asset of assets){
   const key=`bike:${asset.id}:offline`;
   if(!asset.telemetry[0]||now-asset.telemetry[0].observedAt.getTime()>fleetThresholds.offlineMinutes*60000)await upsertFleetAlert({dedupeKey:key,assetId:asset.id,kind:'offline',severity:'warning',title:`${asset.serialNumber} offline`});
   else await resolveFleetAlert(key);
  }
  const cabinets=await prisma.$queryRaw<{id:string;name:string;syncedAt:Date|null;enabled:boolean;available:number;onlineStatus:number}[]>`SELECT "id","name","syncedAt","enabled","available","onlineStatus" FROM "swap_cabinets"`;
  for(const cabinet of cabinets){
   const key=`cabinet:${cabinet.id}:offline`;
   if(cabinet.enabled&&(!cabinet.syncedAt||now-cabinet.syncedAt.getTime()>fleetThresholds.cabinetOfflineMinutes*60000))await upsertFleetAlert({dedupeKey:key,cabinetId:cabinet.id,kind:'cabinet_offline',severity:'warning',title:`${cabinet.name} offline`});
   else await resolveFleetAlert(key);
   const stockKey=`cabinet:${cabinet.id}:empty`;
   if(cabinet.enabled&&cabinet.onlineStatus>0&&cabinet.available===0)await upsertFleetAlert({dedupeKey:stockKey,cabinetId:cabinet.id,kind:'cabinet_empty',severity:'warning',title:`${cabinet.name} needs charged packs`});
   else await resolveFleetAlert(stockKey);
   if(cabinet.syncedAt)await fleetEvent({cabinetId:cabinet.id,kind:'cabinet_snapshot',source:'swap-cabinet',sourceId:`cabinet:${cabinet.id}:${cabinet.syncedAt.toISOString()}`,occurredAt:cabinet.syncedAt,details:{available:cabinet.available,onlineStatus:cabinet.onlineStatus}});
  }
  const cases=await prisma.$queryRaw<{id:string;assetId:string;title:string;createdAt:Date;status:string}[]>`SELECT "id","assetId","title","createdAt","status" FROM "vehicle_maintenance_cases"`;
  for(const item of cases){
   const key=`maintenance:${item.id}:overdue`;
   if(!['resolved','closed'].includes(item.status)&&now-item.createdAt.getTime()>fleetThresholds.maintenanceOverdueHours*3600000)await upsertFleetAlert({dedupeKey:key,assetId:item.assetId,kind:'maintenance_overdue',severity:'warning',title:`Maintenance overdue: ${item.title}`});
   else await resolveFleetAlert(key);
  }
  return NextResponse.json({success:true,checked:{assets:assets.length,cabinets:cabinets.length,maintenance:cases.length}});
 }catch{return NextResponse.json({error:'Fleet sweep unavailable'},{status:503})}
}
