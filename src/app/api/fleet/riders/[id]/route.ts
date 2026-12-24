import {NextResponse} from 'next/server';
import {z} from 'zod';
import {withRoles} from '@/lib/api-handler';
import prisma from '@/lib/prisma';
export const GET=withRoles(['super_admin','operations_admin','finance_admin'],async (request,ctx)=>{
 const id=decodeURIComponent(request.nextUrl.pathname.split('/').filter(Boolean).at(-1)||'');
 const user=await prisma.user.findFirst({where:{id,role:'customer'},select:{id:true,firstName:true,lastName:true,phone:true,email:true,customerStatus:true,createdAt:true}});if(!user)return NextResponse.json({error:'Rider not found'},{status:404});
 const [assignments,trips,tasks,vehicles,swaps]=await Promise.all([
  prisma.vehicleAssignment.findMany({where:{riderId:id},orderBy:{startedAt:'desc'},take:20,include:{asset:{select:{id:true,serialNumber:true,bike:{select:{name:true}}}}}}),
  prisma.fleetTrip.findMany({where:{riderId:id},orderBy:{startedAt:'desc'},take:20}),
  prisma.fleetTask.findMany({where:{createdBy:id},orderBy:{createdAt:'desc'},take:20,select:{id:true,kind:true,title:true,status:true,priority:true,assetId:true,createdAt:true,dueAt:true}}),
  prisma.vehicleAsset.findMany({where:{OR:[{status:'active',imei:{not:null}},{assignments:{some:{riderId:id,endedAt:null}}}]},orderBy:{serialNumber:'asc'},select:{id:true,serialNumber:true,bike:{select:{name:true}}}}),
  prisma.$queryRaw<{id:string;cabinet:string;batterySn:string;amountKobo:number;paymentStatus:string;status:string;updatedAt:Date}[]>`SELECT s."id",c."name" AS "cabinet",s."batterySn",s."amountKobo",s."paymentStatus",s."status",s."updatedAt" FROM "swap_purchases" s JOIN "swap_cabinets" c ON c."id"=s."cabinetId" WHERE s."userId"=${id} ORDER BY s."updatedAt" DESC LIMIT 20`
 ]);
 const includeFinance=['super_admin','finance_admin'].includes(ctx.user.role);
 const [wallet,transactions]=includeFinance?await Promise.all([prisma.wallet.findUnique({where:{userId:id},select:{mainBalance:true,lockedSaving:true,updatedAt:true}}),prisma.paymentTransaction.findMany({where:{userId:id},orderBy:{createdAt:'desc'},take:20,select:{id:true,provider:true,status:true,amount:true,currency:true,providerRef:true,createdAt:true,metadata:true}})]):[null,[]];
 return NextResponse.json({data:{user,vehicles,assignments:assignments.map(item=>({id:item.id,assetId:item.assetId,serialNumber:item.asset.serialNumber,bike:item.asset.bike.name,startedAt:item.startedAt,endedAt:item.endedAt})),trips,tasks,swaps,...(includeFinance?{finance:{wallet:wallet?{mainBalance:Number(wallet.mainBalance),lockedSaving:Number(wallet.lockedSaving),updatedAt:wallet.updatedAt}:null,transactions:transactions.map(item=>({...item,amount:Number(item.amount)}))}}:{})}});
});

const accessAction=z.object({action:z.enum(['suspend','restore','assign_bike','unassign_bike']),reason:z.string().trim().min(5).max(500),assetId:z.uuid().optional()});
export const PATCH=withRoles(['super_admin','operations_admin'],async(request,ctx)=>{
 const id=decodeURIComponent(request.nextUrl.pathname.split('/').filter(Boolean).at(-1)||''),parsed=accessAction.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:'Provide a valid action and reason of 5–500 characters.'},{status:400});
 if(parsed.data.action==='assign_bike'&&!parsed.data.assetId)return NextResponse.json({error:'Choose a bike to assign.'},{status:400});
 const result=await prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id"=${id} FOR UPDATE`;
  const user=await tx.user.findFirst({where:{id,role:'customer'},select:{id:true,customerStatus:true}});if(!user)return {error:'Rider not found'};
  if(parsed.data.action==='assign_bike'||parsed.data.action==='unassign_bike'){
   const current=await tx.vehicleAssignment.findFirst({where:{riderId:id,endedAt:null},orderBy:{startedAt:'desc'}});
   if(parsed.data.action==='unassign_bike'){
    if(!current)return {error:'Rider has no active bike assignment'};if(parsed.data.assetId&&parsed.data.assetId!==current.assetId)return {error:'The selected bike is not assigned to this rider'};
    await tx.vehicleAssignment.update({where:{id:current.id},data:{endedAt:new Date()}});
    await tx.auditLog.create({data:{userId:ctx.user.sub,action:'rider_bike_unassigned',resource:'fleet_rider',resourceId:id,details:JSON.stringify({assetId:current.assetId,reason:parsed.data.reason})}});return {customerStatus:user.customerStatus,assignment:null};
   }
   const assetId=parsed.data.assetId!;await tx.$queryRaw`SELECT "id" FROM "vehicle_assets" WHERE "id"=${assetId} FOR UPDATE`;
   const asset=await tx.vehicleAsset.findUnique({where:{id:assetId},select:{id:true,status:true,imei:true}});if(!asset||asset.status!=='active'||!asset.imei)return {error:'Only an active, connected bike can be assigned'};
   if(current?.assetId===assetId)return {error:'This bike is already assigned to the rider'};
   const conflict=await tx.vehicleAssignment.findFirst({where:{assetId,endedAt:null}});if(conflict)return {error:'This bike is already assigned to another rider'};
   const now=new Date();if(current)await tx.vehicleAssignment.update({where:{id:current.id},data:{endedAt:now}});
   const assignment=await tx.vehicleAssignment.create({data:{assetId,riderId:id,startedAt:now}});
   await tx.auditLog.create({data:{userId:ctx.user.sub,action:'rider_bike_assigned',resource:'fleet_rider',resourceId:id,details:JSON.stringify({assetId,previousAssetId:current?.assetId||null,reason:parsed.data.reason})}});return {customerStatus:user.customerStatus,assignment};
  }
  let nextStatus:string;if(parsed.data.action==='suspend'){if(user.customerStatus==='suspended')return {error:'Rider is already suspended'};nextStatus='suspended'}else{if(user.customerStatus!=='suspended')return {error:'Rider is not suspended'};const previous=await tx.auditLog.findFirst({where:{resource:'fleet_rider',resourceId:id,action:'rider_access_suspended'},orderBy:{createdAt:'desc'},select:{details:true}});const details=previous?.details?JSON.parse(previous.details) as {previousStatus?:string}:{};const allowed=['guest','registered','bnpl_applicant','active_bnpl','defaulted'];if(!details.previousStatus||!allowed.includes(details.previousStatus))return {error:'Previous account state cannot be restored safely; escalate to support'};nextStatus=details.previousStatus}
  await tx.user.update({where:{id},data:{customerStatus:nextStatus as any}});await tx.auditLog.create({data:{userId:ctx.user.sub,action:parsed.data.action==='suspend'?'rider_access_suspended':'rider_access_restored',resource:'fleet_rider',resourceId:id,details:JSON.stringify({previousStatus:user.customerStatus,nextStatus,reason:parsed.data.reason})}});return {customerStatus:nextStatus};
 });if('error'in result)return NextResponse.json({error:result.error},{status:409});return NextResponse.json({data:result});
});
