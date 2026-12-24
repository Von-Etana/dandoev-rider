import {NextResponse} from 'next/server';
import {z} from 'zod';
import {withRoles} from '@/lib/api-handler';
import {fleetRoles,invalid} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';
const input=z.object({operatingArea:z.string().trim().min(2).max(80).nullable()});
export const PATCH=withRoles(fleetRoles,async(request,ctx)=>{
 const {id}=await ctx.params,parsed=input.safeParse(await request.json().catch(()=>null));if(!parsed.success)return invalid('Invalid operating area');
 const existing=await prisma.vehicleAsset.findUnique({where:{id},select:{id:true}});if(!existing)return NextResponse.json({error:'Bike not found'},{status:404});
 const asset=await prisma.$transaction(async tx=>{
  const updated=await tx.vehicleAsset.update({where:{id},data:{operatingArea:parsed.data.operatingArea}});
  await tx.auditLog.create({data:{userId:ctx.user.sub,action:'fleet_area_changed',resource:'vehicle_asset',details:JSON.stringify({assetId:id,operatingArea:updated.operatingArea})}});
  return updated;
 });
 return NextResponse.json({data:{id:asset.id,operatingArea:asset.operatingArea}});
});
