import {randomUUID} from 'node:crypto';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {withAuth} from '@/lib/api-handler';
import prisma from '@/lib/prisma';
const bodySchema=z.object({action:z.enum(['start','end']),tripId:z.string().uuid().optional()});
export const GET=withAuth(async(_request,ctx)=>{
 const data=await prisma.fleetTrip.findMany({where:{riderId:ctx.user.sub},orderBy:{startedAt:'desc'},take:50});
 return NextResponse.json({data,active:data.find(item=>!item.endedAt)||null});
});
export const POST=withAuth(async(request,ctx)=>{
 const parsed=bodySchema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:'Choose a valid trip action.'},{status:400});
 if(parsed.data.action==='start'){
  try{const data=await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id"=${ctx.user.sub} FOR UPDATE`;
   const user=await tx.user.findUnique({where:{id:ctx.user.sub},select:{role:true,customerStatus:true}});if(user?.role!=='customer'||user.customerStatus==='suspended')return {error:'Rider access is suspended. Contact DandoEv support.'};
   const assignment=await tx.vehicleAssignment.findFirst({where:{riderId:ctx.user.sub,endedAt:null},orderBy:{startedAt:'desc'},select:{assetId:true}});if(!assignment)return {error:'No active bike is assigned to this account.'};
   const active=await tx.fleetTrip.findFirst({where:{riderId:ctx.user.sub,endedAt:null}});if(active)return {data:active};
   const now=new Date(),id=randomUUID(),trip=await tx.fleetTrip.create({data:{id,externalId:`rider:${id}`,assetId:assignment.assetId,riderId:ctx.user.sub,startedAt:now,source:'rider_reported_pending_verification'}});
   await tx.fleetEvent.create({data:{id:randomUUID(),assetId:assignment.assetId,kind:'trip_started',source:'rider_app',sourceId:`trip-start:${id}`,occurredAt:now,details:{tripId:trip.id,riderId:ctx.user.sub,verification:'pending_device_confirmation'}}});return {data:trip};
  });return 'error'in data?NextResponse.json({error:data.error},{status:403}):NextResponse.json({data:data.data},{status:data.data.endedAt?200:201});}catch{return NextResponse.json({error:'Ride session could not be started.'},{status:503})}
 }
 const tripId=parsed.data.tripId;if(!tripId)return NextResponse.json({error:'Trip reference is required.'},{status:400});
 try{const data=await prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT "id" FROM "fleet_trips" WHERE "id"=${tripId} FOR UPDATE`;
  const trip=await tx.fleetTrip.findFirst({where:{id:tripId,riderId:ctx.user.sub,endedAt:null}});if(!trip)return null;
  const now=new Date(),updated=await tx.fleetTrip.update({where:{id:trip.id},data:{endedAt:now}});
  await tx.fleetEvent.create({data:{id:randomUUID(),assetId:trip.assetId,kind:'trip_ended',source:'rider_app',sourceId:`trip-end:${trip.id}`,occurredAt:now,details:{tripId:trip.id,riderId:ctx.user.sub,verification:'pending_device_confirmation',distanceKm:null}}});return updated;
 });if(!data)return NextResponse.json({error:'Active trip not found.'},{status:404});return NextResponse.json({data});}catch{return NextResponse.json({error:'Ride session could not be ended.'},{status:503})}
});
