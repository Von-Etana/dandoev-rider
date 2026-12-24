import {NextResponse} from 'next/server';
import {z} from 'zod';
import {withRoles} from '@/lib/api-handler';
import {fleetRoles,pageParams,invalid} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';
import {randomUUID} from 'node:crypto';

export const GET=withRoles(fleetRoles,async request=>{
 const {page,size}=pageParams(request),status=request.nextUrl.searchParams.get('status')||undefined;
 const where=status&&['open','acknowledged','resolved'].includes(status)?{status}:{};
 const [data,total]=await Promise.all([prisma.fleetAlert.findMany({where,orderBy:{lastSeenAt:'desc'},skip:(page-1)*size,take:size}),prisma.fleetAlert.count({where})]);
 return NextResponse.json({data,page,size,total});
});
const manual=z.object({title:z.string().trim().min(5).max(160),severity:z.enum(['normal','high','urgent']),assetId:z.uuid()});
export const POST=withRoles(['super_admin','operations_admin'],async(request,ctx)=>{
 const parsed=manual.safeParse(await request.json().catch(()=>null));if(!parsed.success)return invalid('Choose a bike, severity and a descriptive alert title.');
 const v=parsed.data;if(!await prisma.vehicleAsset.findUnique({where:{id:v.assetId},select:{id:true}}))return invalid('Bike not found.');
 const id=randomUUID();const data=await prisma.$transaction(async tx=>{const alert=await tx.fleetAlert.create({data:{id,dedupeKey:`manual:${id}`,assetId:v.assetId,kind:'staff_reported',title:v.title,severity:v.severity}});await tx.fleetEvent.create({data:{id:randomUUID(),assetId:v.assetId,kind:'staff_alert_reported',source:'staff_portal',sourceId:`staff-alert:${id}`,occurredAt:new Date(),details:{alertId:id,title:v.title,severity:v.severity,staffId:ctx.user.sub}}});await tx.auditLog.create({data:{userId:ctx.user.sub,action:'fleet_alert_created',resource:'fleet_alert',details:JSON.stringify({id,assetId:v.assetId,severity:v.severity})}});return alert});return NextResponse.json({data},{status:201});
});

const action=z.object({id:z.uuid(),action:z.enum(['acknowledge','resolve','assign']),ownerId:z.string().min(1).max(100).nullable().optional(),reason:z.string().trim().min(5).max(500).optional()});
export const PATCH=withRoles(fleetRoles,async(request,ctx)=>{
 const result=action.safeParse(await request.json().catch(()=>null));if(!result.success)return invalid('Invalid alert action');
 const {id,action:operation,ownerId,reason}=result.data;
 if(operation==='assign'&&ownerId===undefined)return invalid('Owner selection required');
 if(operation==='resolve'&&!reason)return invalid('Describe how the alert was resolved.');
 if(ownerId&&!await prisma.user.findFirst({where:{id:ownerId,role:{in:['super_admin','operations_admin']}},select:{id:true}}))return invalid('Choose a fleet operator');
 const existing=await prisma.fleetAlert.findUnique({where:{id}});if(!existing)return NextResponse.json({error:'Alert not found'},{status:404});
 const data=operation==='assign'?{ownerId}:operation==='acknowledge'?{status:'acknowledged',ownerId:existing.ownerId||ctx.user.sub,acknowledgedAt:new Date()}:{status:'resolved',resolvedAt:new Date()};
 const updated=await prisma.$transaction(async tx=>{
  const alert=await tx.fleetAlert.update({where:{id},data});
  await tx.auditLog.create({data:{userId:ctx.user.sub,action:`fleet_alert_${operation}`,resource:'fleet_alert',details:JSON.stringify({id,ownerId,reason})}});
  return alert;
 });
 return NextResponse.json({data:updated});
});
