import {NextRequest,NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {fleetRoles,pageParams} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';

export const GET=withRoles(fleetRoles,async(request:NextRequest,ctx)=>{
 const {serial}=await ctx.params;if(!serial||serial.length>120)return NextResponse.json({error:'Invalid battery serial'},{status:400});
 const {page,size}=pageParams(request);
 const [history,count]=await Promise.all([
  prisma.$queryRaw<{id:string;cabinetId:string;station:string;userId:string;firstName:string;lastName:string;amountKobo:number;batterySoc:number|null;paymentStatus:string;status:string;createdAt:Date;updatedAt:Date}[]>`SELECT s."id",s."cabinetId",c."name" AS "station",s."userId",u."firstName",u."lastName",s."amountKobo",s."batterySoc",s."paymentStatus",s."status",s."createdAt",s."updatedAt" FROM "swap_purchases" s JOIN "swap_cabinets" c ON c."id"=s."cabinetId" JOIN "users" u ON u."id"=s."userId" WHERE s."batterySn"=${serial} ORDER BY s."createdAt" DESC OFFSET ${(page-1)*size} LIMIT ${size}`,
  prisma.$queryRaw<{count:bigint}[]>`SELECT COUNT(*)::bigint AS "count" FROM "swap_purchases" WHERE "batterySn"=${serial}`
 ]);
 if(!Number(count[0]?.count))return NextResponse.json({error:'No swap history for this battery'},{status:404});
 return NextResponse.json({data:{serial,history:history.map(item=>({...item,riderName:`${item.firstName} ${item.lastName}`.trim()})),telemetry:{chargePercent:null,healthPercent:null,cycleCount:null,verifiedLocation:null},source:'Recorded swap purchases only. Payment or cabinet status does not prove physical battery location.'},page,size,total:Number(count[0].count)});
});
