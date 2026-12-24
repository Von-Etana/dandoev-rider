import {randomInt} from 'node:crypto';
import {NextResponse} from 'next/server';
import {withAuth} from '@/lib/api-handler';
import prisma from '@/lib/prisma';
import {expireBikeCommands} from '@/lib/expire-bike-commands';
import {accessPolicy} from '@/lib/bike-access-policy';
export const GET=withAuth(async(request,ctx)=>{
 const id=decodeURIComponent(request.nextUrl.pathname.split('/').filter(Boolean).at(-2)||'');
 const assignment=await prisma.vehicleAssignment.findFirst({where:{assetId:id,riderId:ctx.user.sub,endedAt:null},select:{id:true}});if(!assignment)return NextResponse.json({error:'This bike is not assigned to your account.'},{status:403});
 const data=await prisma.vehicleCommand.findMany({where:{assetId:id,riderId:ctx.user.sub},orderBy:{requestedAt:'desc'},take:20});return NextResponse.json({data});
});
export const POST=withAuth(async(request,ctx)=>{
 const id=decodeURIComponent(request.nextUrl.pathname.split('/').filter(Boolean).at(-2)||''),body=await request.json().catch(()=>null);
 if(!body||!['unlock','lock'].includes(body.operation))return NextResponse.json({error:'Unsupported rider bike command.'},{status:400});
 const user=await prisma.user.findUnique({where:{id:ctx.user.sub},select:{role:true,customerStatus:true}});if(user?.role!=='customer')return NextResponse.json({error:'Rider account required.'},{status:403});if(user.customerStatus==='suspended'&&body.operation==='unlock')return NextResponse.json({error:'Rider access is suspended. You may lock your assigned bike, but cannot unlock it.'},{status:403});
 try{const result=await prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT "id" FROM "vehicle_assets" WHERE "id"=${id} FOR UPDATE`;
  const assignment=await tx.vehicleAssignment.findFirst({where:{assetId:id,riderId:ctx.user.sub,endedAt:null},select:{id:true}});if(!assignment)return {error:'This bike is not assigned to your account.'};
  const asset=await tx.vehicleAsset.findUnique({where:{id}});if(!asset)return {error:'Bike not found'};
  const telemetry=await tx.vehicleTelemetry.findFirst({where:{assetId:id},orderBy:{observedAt:'desc'}});
  const denied=accessPolicy(body.operation,asset,telemetry);if(denied)return {error:denied};
  await expireBikeCommands(tx,id);
  if(await tx.vehicleCommand.findFirst({where:{assetId:id,status:{in:['requested','queued','dispatched','acknowledged']}}}))return {error:'A bike command is already pending.'};
  const unlockSession=body.operation==='lock'?await tx.vehicleCommand.findFirst({where:{assetId:id,operation:'unlock',status:'applied'},orderBy:{requestedAt:'desc'},select:{actor:true,sequence:true}}):null;
  if(body.operation==='lock'&&!unlockSession)return {error:'No device-confirmed unlock session is available.'};
  const command=await tx.vehicleCommand.create({data:{assetId:id,riderId:ctx.user.sub,actor:1,operation:body.operation,sequence:randomInt(1,2147483647),expiresAt:new Date(Date.now()+30000)}});
  await tx.auditLog.create({data:{userId:ctx.user.sub,action:'rider_bike_command_requested',resource:'vehicle_command',details:JSON.stringify({commandId:command.id,assetId:id,operation:body.operation,unlockSession:unlockSession?.sequence??null})}});
  return {command};
 });return 'error'in result?NextResponse.json({error:result.error},{status:409}):NextResponse.json({data:result.command},{status:202});}catch{return NextResponse.json({error:'Bike command unavailable.'},{status:409})}
});
