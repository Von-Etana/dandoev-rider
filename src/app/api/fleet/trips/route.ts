import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {fleetRoles,pageParams} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';
export const GET=withRoles(fleetRoles,async request=>{
 const {page,size}=pageParams(request),assetId=request.nextUrl.searchParams.get('assetId')||undefined,source=request.nextUrl.searchParams.get('source')||undefined,search=request.nextUrl.searchParams.get('search')?.trim()||'';
 const matchingAssets=search?await prisma.vehicleAsset.findMany({where:{OR:[{serialNumber:{contains:search,mode:'insensitive'}},{bike:{name:{contains:search,mode:'insensitive'}}}]},select:{id:true}}):[];
 const matchingRiders=search?await prisma.user.findMany({where:{role:'customer',OR:[{firstName:{contains:search,mode:'insensitive'}},{lastName:{contains:search,mode:'insensitive'}},{phone:{contains:search}}]},select:{id:true}}):[];
 const searchOr=search?[{assetId:{in:matchingAssets.map(asset=>asset.id)}},{riderId:{in:matchingRiders.map(rider=>rider.id)}}]:[];
 const where={...(assetId?{assetId}:{}),...(source?{source}:{}),...(search?{OR:searchOr.length?searchOr:[{id:'__no_match__'}]}:{})};
 const [trips,total]=await Promise.all([prisma.fleetTrip.findMany({where,orderBy:{startedAt:'desc'},skip:(page-1)*size,take:size}),prisma.fleetTrip.count({where})]);
 const assetIds=[...new Set(trips.map(trip=>trip.assetId))],riderIds=[...new Set(trips.map(trip=>trip.riderId).filter((id):id is string=>!!id))];
 const [assets,riders]=await Promise.all([prisma.vehicleAsset.findMany({where:{id:{in:assetIds}},select:{id:true,serialNumber:true}}),prisma.user.findMany({where:{id:{in:riderIds}},select:{id:true,firstName:true,lastName:true}})]);
 const assetNames=new Map(assets.map(item=>[item.id,item.serialNumber])),riderNames=new Map(riders.map(item=>[item.id,`${item.firstName} ${item.lastName}`.trim()]));
 return NextResponse.json({data:trips.map(trip=>({...trip,serialNumber:assetNames.get(trip.assetId)||'Unknown bike',riderName:trip.riderId?riderNames.get(trip.riderId)||'Unknown rider':null})),page,size,total,source:'OMNI gateway trips and rider-reported sessions; verify source before treating a trip as confirmed'});
});
