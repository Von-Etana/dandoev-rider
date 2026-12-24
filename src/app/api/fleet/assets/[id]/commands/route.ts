import {randomInt} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import {withRoles,type ApiContext} from '@/lib/api-handler';
import prisma from '@/lib/prisma';
import {expireBikeCommands} from '@/lib/expire-bike-commands';
import {accessOperations,accessPolicy,type AccessOperation} from '@/lib/bike-access-policy';
const roles=['super_admin','operations_admin'];
export const GET=withRoles(roles,async(_request:NextRequest,ctx:ApiContext)=>{
 const {id}=await ctx.params;
 const asset=await prisma.vehicleAsset.findUnique({where:{id}});if(!asset)return NextResponse.json({error:'Bike not found'},{status:404});
 const telemetry=await prisma.vehicleTelemetry.findFirst({where:{assetId:id},orderBy:{observedAt:'desc'}});
 const commands=await prisma.vehicleCommand.findMany({where:{assetId:id},orderBy:{requestedAt:'desc'},take:10});
 const unlockSession=await prisma.vehicleCommand.findFirst({where:{assetId:id,operation:'unlock',status:'applied'},orderBy:{requestedAt:'desc'},select:{id:true}});
 const pending=commands.find(command=>['requested','queued','dispatched','acknowledged'].includes(command.status)&&command.expiresAt.getTime()>Date.now());
 return NextResponse.json({data:{panelButtonState:asset.panelButtonState,panelButtonConfirmedAt:asset.panelButtonConfirmedAt,lockState:telemetry&&Date.now()-telemetry.observedAt.getTime()<=120000?telemetry.lockState:'unknown',lockConfirmedAt:telemetry?.observedAt??null,unlockBlocked:!!asset.unlockBlockedAt,commands,availability:Object.fromEntries(accessOperations.map(operation=>[operation,pending?'A command is already pending':accessPolicy(operation,asset,telemetry)||(operation==='lock'&&!unlockSession?'No confirmed unlock session available':null)]))}});
});
export const POST=withRoles(roles,async(request:NextRequest,ctx:ApiContext)=>{
 const {id}=await ctx.params,body=await request.json().catch(()=>null);
 if(!body||!accessOperations.includes(body.operation)||typeof body.reason!=='string'||body.reason.trim().length<5||body.reason.length>500)return NextResponse.json({error:'Choose a control and provide a reason of 5–500 characters'},{status:400});
 try{
  const result=await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT "id" FROM "vehicle_assets" WHERE "id"=${id} FOR UPDATE`;
   const asset=await tx.vehicleAsset.findUnique({where:{id}});if(!asset)return {error:'Bike not found'};
   const telemetry=await tx.vehicleTelemetry.findFirst({where:{assetId:id},orderBy:{observedAt:'desc'}});
   const denied=accessPolicy(body.operation as AccessOperation,asset,telemetry);if(denied)return {error:denied};
   await expireBikeCommands(tx,id);
   if(await tx.vehicleCommand.findFirst({where:{assetId:id,status:{in:['requested','queued','dispatched','acknowledged']}}}))return {error:'A command is already pending'};
   if(body.operation==='lock'&&!await tx.vehicleCommand.findFirst({where:{assetId:id,operation:'unlock',status:'applied'}}))return {error:'No confirmed unlock session available'};
   const command=await tx.vehicleCommand.create({data:{assetId:id,riderId:ctx.user.sub,actor:2,operation:body.operation,reason:body.reason.trim(),sequence:randomInt(1,2147483647),expiresAt:new Date(Date.now()+30000)}});
   await tx.auditLog.create({data:{userId:ctx.user.sub,action:'bike_access_requested',resource:'vehicle_command',details:JSON.stringify({commandId:command.id,assetId:id,operation:body.operation,reason:body.reason.trim()})}});
   return {command};
  });
  return 'error' in result?NextResponse.json({error:result.error},{status:409}):NextResponse.json({data:result.command},{status:202});
 }catch{return NextResponse.json({error:'Bike control unavailable or another command is pending'},{status:409})}
});
