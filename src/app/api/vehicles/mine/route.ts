import {NextResponse} from 'next/server';
import {withAuth} from '@/lib/api-handler';
import {accessPolicy} from '@/lib/bike-access-policy';
import prisma from '@/lib/prisma';
export const GET=withAuth(async(_request,ctx)=>{
 const user=await prisma.user.findUnique({where:{id:ctx.user.sub},select:{role:true,customerStatus:true}});
 if(user?.role!=='customer')return NextResponse.json({error:'Rider account required.'},{status:403});
 const assignments=await prisma.vehicleAssignment.findMany({where:{riderId:ctx.user.sub,endedAt:null},orderBy:{startedAt:'desc'},take:5,include:{asset:{include:{bike:true,telemetry:{orderBy:{observedAt:'desc'},take:1}}}}});
 const data=await Promise.all(assignments.map(async assignment=>{const asset=assignment.asset,telemetry=asset.telemetry[0]||null,position=await prisma.vehiclePosition.findFirst({where:{assetId:asset.id},orderBy:{observedAt:'desc'}});return {id:assignment.id,startedAt:assignment.startedAt,asset:{id:asset.id,serialNumber:asset.serialNumber,bike:asset.bike,telemetry,position:position?{latitude:Number(position.latitude),longitude:Number(position.longitude),estimated:position.estimated,observedAt:position.observedAt}:null,remoteUnlockAvailable:user.customerStatus!=='suspended'&&!accessPolicy('unlock',asset,telemetry),remoteLockAvailable:!accessPolicy('lock',asset,telemetry),riderSuspended:user.customerStatus==='suspended'}};}));
 return NextResponse.json({data});
});
