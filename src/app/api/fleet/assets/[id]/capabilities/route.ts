import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {withRoles,type ApiContext} from '@/lib/api-handler';
import prisma from '@/lib/prisma';
const schema=z.object({firmwareVersion:z.string().min(1).max(100),lock:z.boolean(),unlock:z.boolean(),panelButton:z.boolean(),stationary:z.boolean(),evidence:z.string().min(10).max(1000),status:z.enum(['active','inventory']).optional()});
export const POST=withRoles(['super_admin'],async(request:NextRequest,ctx:ApiContext)=>{
 const {id}=await ctx.params,parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:'Firmware, capability flags and bench test evidence are required'},{status:400});
 try{
  await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT "id" FROM "vehicle_assets" WHERE "id"=${id} FOR UPDATE`;
   const value={...parsed.data,verifiedBy:ctx.user.sub,verifiedAt:new Date().toISOString()};
   await tx.vehicleAsset.update({where:{id},data:{firmwareVersion:value.firmwareVersion,accessCapabilities:value,...(value.status?{status:value.status}:{})}});
   await tx.auditLog.create({data:{userId:ctx.user.sub,action:'bike_capabilities_verified',resource:'vehicle_asset',details:JSON.stringify({assetId:id,...value})}});
  });
  return NextResponse.json({success:true});
 }catch{return NextResponse.json({error:'Capability update unavailable'},{status:503})}
});
