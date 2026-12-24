import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {fleetRoles,pageParams} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';

export const GET=withRoles(fleetRoles,async(request,ctx)=>{
 const {id}=await ctx.params;
 if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:'Invalid bike'},{status:400});
 const asset=await prisma.vehicleAsset.findUnique({where:{id},select:{id:true}});if(!asset)return NextResponse.json({error:'Bike not found'},{status:404});
 const {page,size}=pageParams(request);
 const [positions,events,trips,commands,maintenance,totalPositions]=await Promise.all([
  prisma.vehiclePosition.findMany({where:{assetId:id},orderBy:{observedAt:'desc'},skip:(page-1)*size,take:size,select:{latitude:true,longitude:true,estimated:true,observedAt:true}}),
  prisma.fleetEvent.findMany({where:{assetId:id},orderBy:{occurredAt:'desc'},take:20}),
  prisma.fleetTrip.findMany({where:{assetId:id},orderBy:{startedAt:'desc'},take:10}),
  prisma.vehicleCommand.findMany({where:{assetId:id},orderBy:{requestedAt:'desc'},take:10,select:{id:true,operation:true,status:true,requestedAt:true}}),
  prisma.$queryRaw<{id:string;title:string;status:string;createdAt:Date}[]>`SELECT "id","title","status","createdAt" FROM "vehicle_maintenance_cases" WHERE "assetId"=${id} ORDER BY "createdAt" DESC LIMIT 10`,
  prisma.vehiclePosition.count({where:{assetId:id}}),
 ]);
 return NextResponse.json({data:{positions:positions.map(position=>({...position,latitude:Number(position.latitude),longitude:Number(position.longitude)})),events,trips,commands,maintenance},page,size,totalPositions});
});
