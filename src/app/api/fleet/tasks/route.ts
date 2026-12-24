import {randomUUID} from 'node:crypto';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {withRoles} from '@/lib/api-handler';
import {pageParams,invalid} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';

const input=z.object({kind:z.enum(['recovery','battery_replacement','maintenance','cabinet_service']),title:z.string().trim().min(5).max(160),description:z.string().max(2000).default(''),priority:z.enum(['normal','high','urgent']).default('normal'),assetId:z.uuid().optional(),cabinetId:z.string().max(100).optional(),alertId:z.uuid().optional(),assigneeId:z.string().min(1).max(100).optional(),dueAt:z.iso.datetime().optional()});
export const GET=withRoles(['super_admin','operations_admin','finance_admin'],async request=>{
 const {page,size}=pageParams(request),status=request.nextUrl.searchParams.get('status')||undefined,search=request.nextUrl.searchParams.get('search')?.trim()||undefined;
 const where={...(status&&['open','in_progress','completed','cancelled'].includes(status)?{status}:{}),...(search?{title:{contains:search,mode:'insensitive' as const}}:{})};
 const [data,total]=await Promise.all([prisma.fleetTask.findMany({where,orderBy:{createdAt:'desc'},skip:(page-1)*size,take:size}),prisma.fleetTask.count({where})]);
 return NextResponse.json({data,page,size,total});
});
export const POST=withRoles(['super_admin','operations_admin'],async(request,ctx)=>{
 const parsed=input.safeParse(await request.json().catch(()=>null));if(!parsed.success)return invalid('Invalid task');
 const value=parsed.data;if(!value.assetId&&!value.cabinetId)return invalid('Select a bike or station');
 if(value.assetId&&!await prisma.vehicleAsset.findUnique({where:{id:value.assetId},select:{id:true}}))return invalid('Bike not found');
 if(value.assigneeId&&!await prisma.user.findFirst({where:{id:value.assigneeId,role:{in:['super_admin','operations_admin']}},select:{id:true}}))return invalid('Choose an active fleet operator');
 if(value.cabinetId){const cabinets=await prisma.$queryRaw<{id:string}[]>`SELECT "id" FROM "swap_cabinets" WHERE "id"=${value.cabinetId}`;if(!cabinets.length)return invalid('Station not found')}
 const data=await prisma.$transaction(async tx=>{
  const task=await tx.fleetTask.create({data:{id:randomUUID(),kind:value.kind,title:value.title,description:value.description,priority:value.priority,assetId:value.assetId,cabinetId:value.cabinetId,alertId:value.alertId,assigneeId:value.assigneeId,createdBy:ctx.user.sub,dueAt:value.dueAt?new Date(value.dueAt):undefined}});
  await tx.auditLog.create({data:{userId:ctx.user.sub,action:'fleet_task_created',resource:'fleet_task',details:JSON.stringify({id:task.id,kind:task.kind,assetId:task.assetId,cabinetId:task.cabinetId})}});
  return task;
 });
 return NextResponse.json({data},{status:201});
});
const update=z.object({id:z.uuid(),status:z.enum(['open','in_progress','completed','cancelled']).optional(),assigneeId:z.string().min(1).max(100).nullable().optional()});
export const PATCH=withRoles(['super_admin','operations_admin'],async(request,ctx)=>{
 const parsed=update.safeParse(await request.json().catch(()=>null));if(!parsed.success)return invalid('Invalid task update');
 const {id,status,assigneeId}=parsed.data;if(!status&&assigneeId===undefined)return invalid('No change');
 if(assigneeId&&!await prisma.user.findFirst({where:{id:assigneeId,role:{in:['super_admin','operations_admin']}},select:{id:true}}))return invalid('Choose an active fleet operator');
 const existing=await prisma.fleetTask.findUnique({where:{id}});if(!existing)return NextResponse.json({error:'Task not found'},{status:404});
 const data=await prisma.$transaction(async tx=>{
  const task=await tx.fleetTask.update({where:{id},data:{status,assigneeId,completedAt:status==='completed'?new Date():status?null:undefined,completedBy:status==='completed'?ctx.user.sub:status?null:undefined}});
  await tx.auditLog.create({data:{userId:ctx.user.sub,action:'fleet_task_updated',resource:'fleet_task',details:JSON.stringify({id,status,assigneeId})}});
  return task;
 });
 return NextResponse.json({data});
});
