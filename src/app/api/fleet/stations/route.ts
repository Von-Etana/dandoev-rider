import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {fleetRoles,pageParams} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {invalid} from '@/lib/fleet-api';
export const GET=withRoles(fleetRoles,async request=>{
 const {page,size}=pageParams(request),search=request.nextUrl.searchParams.get('search')?.trim()||undefined;
 const [data,total]=await Promise.all([prisma.$queryRaw<{id:string;name:string;address:string;enabled:boolean;onlineStatus:number;available:number;syncedAt:Date|null;latitude:number|null;longitude:number|null;hours:string;ports:unknown}[]>`SELECT "id","name","address","enabled","onlineStatus","available","syncedAt","latitude","longitude","hours","ports" FROM "swap_cabinets" WHERE (${!search} OR "name" ILIKE ${'%'+search+'%'}) ORDER BY "name" OFFSET ${(page-1)*size} LIMIT ${size}`,prisma.$queryRaw<{count:bigint}[]>`SELECT COUNT(*)::bigint AS "count" FROM "swap_cabinets" WHERE (${!search} OR "name" ILIKE ${'%'+search+'%'})`]);
 return NextResponse.json({data,page,size,total:Number(total[0]?.count||0)});
});
const stationInput=z.object({deviceCode:z.string().trim().min(3).max(100),name:z.string().trim().min(3).max(120),address:z.string().trim().min(5).max(300),hours:z.string().trim().max(120).default(''),latitude:z.number().min(-90).max(90).nullable().default(null),longitude:z.number().min(-180).max(180).nullable().default(null)});
export const POST=withRoles(['super_admin','operations_admin'],async(request,ctx)=>{
 const parsed=stationInput.safeParse(await request.json().catch(()=>null));if(!parsed.success)return invalid('Enter a valid device code, station name and address.');
 const value=parsed.data,id=randomUUID();
 try{await prisma.$transaction(async tx=>{await tx.$executeRaw`INSERT INTO "swap_cabinets" ("id","deviceCode","name","address","hours","latitude","longitude","enabled","onlineStatus","available") VALUES (${id},${value.deviceCode},${value.name},${value.address},${value.hours},${value.latitude},${value.longitude},false,0,0)`;await tx.auditLog.create({data:{userId:ctx.user.sub,action:'swap_station_registered',resource:'swap_cabinet',details:JSON.stringify({id,deviceCode:value.deviceCode,name:value.name})}})});return NextResponse.json({data:{id,...value,enabled:false,onlineStatus:0,available:0}},{status:201})}catch{return NextResponse.json({error:'Station could not be registered. Check the device code is unique and the swap migration is applied.'},{status:409})}
});
