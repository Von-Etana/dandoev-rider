import {randomUUID} from 'node:crypto';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {withAuth} from '@/lib/api-handler';
import prisma from '@/lib/prisma';
const schema=z.object({title:z.string().trim().min(4).max(120),description:z.string().trim().min(5).max(2000),severity:z.enum(['normal','high','urgent']).optional()});
export const POST=withAuth(async(request,ctx)=>{
 const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:'Enter a title and a short description.'},{status:400});
 const assignment=await prisma.vehicleAssignment.findFirst({where:{riderId:ctx.user.sub,endedAt:null},orderBy:{startedAt:'desc'},select:{assetId:true,asset:{select:{serialNumber:true}}}});
 if(!assignment)return NextResponse.json({error:'No active bike is assigned to this account.'},{status:409});
 const now=new Date(),id=randomUUID(),input=parsed.data;
 const data=await prisma.$transaction(async tx=>{
  await tx.fleetEvent.create({data:{id:randomUUID(),assetId:assignment.assetId,kind:'bike_theft_reported',source:'rider_app',sourceId:'rider:theft:'+id,occurredAt:now,details:{reportId:id,title:input.title,description:input.description,riderId:ctx.user.sub,serialNumber:assignment.asset.serialNumber}}});
  const task=await tx.fleetTask.create({data:{id,kind:'recovery',title:input.title,description:`Rider report from ${ctx.user.sub} · ${assignment.asset.serialNumber}\n\n${input.description}`,priority:input.severity||'urgent',assetId:assignment.assetId,createdBy:ctx.user.sub}});
  await tx.fleetAlert.create({data:{id:randomUUID(),dedupeKey:`rider_theft:${id}`,assetId:assignment.assetId,kind:'rider_theft_reported',severity:'critical',title:'Rider reported bike stolen',firstSeenAt:now,lastSeenAt:now}});
  await tx.auditLog.create({data:{userId:ctx.user.sub,action:'rider_theft_submitted',resource:'fleet_task',details:JSON.stringify({taskId:task.id,assetId:assignment.assetId,reportId:id})}});
  return task;
 });
 return NextResponse.json({data:{id:data.id,status:data.status,assetId:data.assetId,createdAt:data.createdAt,reference:`DE-${data.id.slice(0,8).toUpperCase()}`}},{status:201});
});
