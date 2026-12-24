import {randomUUID} from 'node:crypto';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {withAuth} from '@/lib/api-handler';
import prisma from '@/lib/prisma';
const schema=z.object({preferredAt:z.iso.datetime(),description:z.string().trim().min(5).max(1500)});
export const GET=withAuth(async(_request,ctx)=>{const data=await prisma.fleetTask.findMany({where:{createdBy:ctx.user.sub,kind:'maintenance',title:{startsWith:'Service booking:'}},orderBy:{createdAt:'desc'},take:50});return NextResponse.json({data});});
export const POST=withAuth(async(request,ctx)=>{
 const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:'Choose a valid service date and describe the issue.'},{status:400});
 const preferredAt=new Date(parsed.data.preferredAt);if(preferredAt.getTime()<Date.now()-60000||preferredAt.getTime()>Date.now()+180*86400000)return NextResponse.json({error:'Choose a date within the next six months.'},{status:400});
 const assignment=await prisma.vehicleAssignment.findFirst({where:{riderId:ctx.user.sub,endedAt:null},orderBy:{startedAt:'desc'},select:{assetId:true,asset:{select:{serialNumber:true}}}});if(!assignment)return NextResponse.json({error:'No active bike is assigned to this account.'},{status:409});
 const now=new Date(),id=randomUUID(),data=await prisma.$transaction(async tx=>{const task=await tx.fleetTask.create({data:{id,kind:'maintenance',title:`Service booking: ${assignment.asset.serialNumber}`,description:`Requested by rider ${ctx.user.sub}. ${parsed.data.description}`,priority:'normal',assetId:assignment.assetId,createdBy:ctx.user.sub,dueAt:preferredAt}});await tx.fleetEvent.create({data:{id:randomUUID(),assetId:assignment.assetId,kind:'service_booking_requested',source:'rider_app',sourceId:`service-booking:${id}`,occurredAt:now,details:{taskId:id,riderId:ctx.user.sub,preferredAt:preferredAt.toISOString(),description:parsed.data.description}}});await tx.auditLog.create({data:{userId:ctx.user.sub,action:'rider_service_booking_submitted',resource:'fleet_task',details:JSON.stringify({taskId:id,assetId:assignment.assetId,preferredAt})}});return task;});
 return NextResponse.json({data:{id:data.id,status:data.status,preferredAt:data.dueAt,reference:`DE-${data.id.slice(0,8).toUpperCase()}`}},{status:201});
});
