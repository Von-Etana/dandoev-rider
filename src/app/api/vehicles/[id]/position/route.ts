import {NextResponse} from 'next/server';
import {withAuth} from '@/lib/api-handler';
import prisma from '@/lib/prisma';
export const GET=withAuth(async(request,ctx)=>{
 const id=decodeURIComponent(request.nextUrl.pathname.split('/').filter(Boolean).at(-2)||'');
 const assignment=await prisma.vehicleAssignment.findFirst({where:{assetId:id,riderId:ctx.user.sub,endedAt:null},select:{id:true}});if(!assignment)return NextResponse.json({error:'This bike is not assigned to your account.'},{status:403});
 const point=await prisma.vehiclePosition.findFirst({where:{assetId:id},orderBy:{observedAt:'desc'}});return NextResponse.json({data:point?{latitude:Number(point.latitude),longitude:Number(point.longitude),estimated:point.estimated,observedAt:point.observedAt}:null});
});
