import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {fleetRoles,pageParams} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';

export const GET=withRoles(fleetRoles,async request=>{
 const {page,size}=pageParams(request),assetId=request.nextUrl.searchParams.get('assetId')||undefined;
 const where=assetId?{assetId}:{};
 const [data,total]=await Promise.all([prisma.fleetEvent.findMany({where,orderBy:{occurredAt:'desc'},skip:(page-1)*size,take:size}),prisma.fleetEvent.count({where})]);
 return NextResponse.json({data,page,size,total});
});
