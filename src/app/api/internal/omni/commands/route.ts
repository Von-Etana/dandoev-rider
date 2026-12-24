import {NextRequest,NextResponse} from 'next/server';
import prisma from '@/lib/prisma';
import {authorizedOmniRequest} from '@/lib/omni-ingest';
import {expireBikeCommands} from '@/lib/expire-bike-commands';
import {accessOperations} from '@/lib/bike-access-policy';
import {dispatchEligibility} from '@/lib/bike-command-dispatch';
import {fleetEvent,upsertFleetAlert,resolveFleetAlert} from '@/lib/fleet-operations';

const terminal=['applied','failed','expired','unknown'];

export async function GET(request:NextRequest){
 if(!authorizedOmniRequest(request,''))return NextResponse.json({error:'Unauthorized'},{status:401});
 if(!['OMNI_REMOTE_UNLOCK_ENABLED','OMNI_REMOTE_LOCK_ENABLED','OMNI_PANEL_BUTTON_ENABLED'].some(flag=>process.env[flag]==='true'))return NextResponse.json({data:[]});
 const imeis=(request.nextUrl.searchParams.get('imeis')||'').split(',').filter(value=>/^\d{15}$/.test(value)).slice(0,1000);
 if(!imeis.length)return NextResponse.json({data:[]});
 try{
  const now=new Date();
  await prisma.$transaction(tx=>expireBikeCommands(tx));
  const candidates=await prisma.vehicleCommand.findMany({where:{operation:{in:[...accessOperations]},status:'requested',expiresAt:{gt:now},asset:{imei:{in:imeis},status:'active',firmwareVersion:{not:null}}},include:{asset:true},orderBy:{requestedAt:'asc'},take:20});
  const data=[];
  for(const command of candidates){
   const claimed=await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "id" FROM "vehicle_assets" WHERE "id"=${command.assetId} FOR UPDATE`;
    const eligible=await dispatchEligibility(tx,command);if('error' in eligible)return null;
    const changed=await tx.vehicleCommand.updateMany({where:{id:command.id,status:'requested',expiresAt:{gt:new Date()}},data:{status:'queued'}});
    if(!changed.count)return null;
    return {id:command.id,imei:eligible.asset.imei,operation:command.operation,unlockSession:eligible.unlockSession,source:'app',actor:command.actor,sequence:command.sequence,expiresAt:command.expiresAt.getTime()};
   });
   if(claimed)data.push(claimed);
  }
  return NextResponse.json({data});
 }catch{return NextResponse.json({error:'Command service unavailable'},{status:503})}
}

export async function POST(request:NextRequest){
 const raw=await request.text();
 if(raw.length>1024||!authorizedOmniRequest(request,raw))return NextResponse.json({error:'Unauthorized'},{status:401});
 let input:unknown;try{input=JSON.parse(raw)}catch{return NextResponse.json({error:'Invalid JSON'},{status:400})}
 const value=input as {id?:unknown;status?:unknown};
 if(typeof value?.id!=='string'||!['dispatched','acknowledged','applied','failed','expired','unknown'].includes(String(value.status)))return NextResponse.json({error:'Invalid status report'},{status:400});
 try{
  const command=await prisma.vehicleCommand.findUnique({where:{id:value.id}});
  if(!command)return NextResponse.json({error:'Command not found'},{status:404});
  if(terminal.includes(command.status))return NextResponse.json({accepted:false,status:command.status});
  if(command.expiresAt.getTime()<=Date.now()){
   await prisma.$transaction(tx=>expireBikeCommands(tx,command.assetId));
   return NextResponse.json({accepted:false,status:'unknown'});
  }
  const allowed:Record<string,string[]>={queued:['dispatched','failed','expired','unknown'],dispatched:['acknowledged','applied','failed','unknown'],acknowledged:['applied','failed','unknown']};
  if(!allowed[command.status]?.includes(String(value.status)))return NextResponse.json({error:'Invalid transition'},{status:409});
  const changed=await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT "id" FROM "vehicle_assets" WHERE "id"=${command.assetId} FOR UPDATE`;
   let eligible:Awaited<ReturnType<typeof dispatchEligibility>>|undefined;
   if(value.status==='dispatched'){eligible=await dispatchEligibility(tx,command);if('error' in eligible)return {count:0};}
   const updated=await tx.vehicleCommand.updateMany({where:{id:command.id,status:command.status,expiresAt:{gt:new Date()},...(value.status==='dispatched'&&command.operation==='unlock'?{asset:{unlockBlockedAt:null,status:'active'}}:{})},data:{status:String(value.status)}});
   if(updated.count){
    if(value.status==='applied'&&command.operation.includes('panel_button'))await tx.vehicleAsset.update({where:{id:command.assetId},data:{panelButtonState:command.operation==='enable_panel_button'?'enabled':'disabled',panelButtonConfirmedAt:new Date()}});
    await tx.auditLog.create({data:{userId:command.riderId,action:'bike_access_outcome',resource:'vehicle_command',details:JSON.stringify({commandId:command.id,operation:command.operation,status:value.status})}});
   }
   return {...updated,stationaryVerifiedAt:eligible&&'telemetry' in eligible?eligible.telemetry?.observedAt.getTime():undefined,capability:eligible?.asset?{verified:true,firmwareVersion:eligible.asset.firmwareVersion}:undefined};
  });
  if(changed.count&&terminal.includes(String(value.status))){
   await fleetEvent({assetId:command.assetId,kind:'command_outcome',source:'omni',sourceId:`command:${command.id}:${value.status}`,occurredAt:new Date(),details:{commandId:command.id,operation:command.operation,status:value.status}});
   const alertKey=`bike:${command.assetId}:command:${command.id}`;
   if(value.status==='failed'||value.status==='unknown'||value.status==='expired')await upsertFleetAlert({dedupeKey:alertKey,assetId:command.assetId,kind:'command_failed',severity:'critical',title:`${command.operation.replaceAll('_',' ')}: ${value.status}`});
   else await resolveFleetAlert(alertKey);
  }
  return NextResponse.json({accepted:changed.count===1,status:changed.count?value.status:command.status,...changed});
 }catch{return NextResponse.json({error:'Command service unavailable'},{status:503})}
}
