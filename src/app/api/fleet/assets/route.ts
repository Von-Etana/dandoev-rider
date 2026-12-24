import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {withRoles} from '@/lib/api-handler';
import prisma from '@/lib/prisma';

const input=z.object({imei:z.string().regex(/^\d{15}$/),serialNumber:z.string().min(3).max(80),chassisNumber:z.string().trim().min(4).max(64).transform((v)=>v.toUpperCase()).optional(),bikeId:z.string().uuid(),operatingArea:z.string().trim().min(2).max(80).optional()});
export const GET=withRoles(['super_admin','operations_admin'],async()=>{
 const bikes=await prisma.bike.findMany({select:{id:true,name:true},orderBy:{name:'asc'}});
 return NextResponse.json({success:true,data:bikes});
});
export const POST=withRoles(['super_admin','operations_admin'],async(request:NextRequest)=>{
 const body=await request.json().catch(()=>null),parsed=input.safeParse(body);
 if(!parsed.success)return NextResponse.json({error:'Invalid vehicle asset'},{status:400});
 try{
  const asset=await prisma.vehicleAsset.create({data:parsed.data});
  return NextResponse.json({success:true,data:{id:asset.id,serialNumber:asset.serialNumber,chassisNumber:asset.chassisNumber,bikeId:asset.bikeId}},{status:201});
 }catch{return NextResponse.json({error:'Vehicle could not be registered'},{status:409})}
});
