import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {fleetRoles,pageParams} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';
export const GET=withRoles(fleetRoles,async request=>{
 const {page,size}=pageParams(request),search=request.nextUrl.searchParams.get('search')?.trim()||'';
 const rows=await prisma.$queryRaw<{id:string;userId:string;cabinetId:string;cabinet:string;batterySn:string;amountKobo:number;paymentStatus:string;status:string;updatedAt:Date;firstName:string;lastName:string;phone:string|null}[]>`SELECT s."id",s."userId",s."cabinetId",c."name" AS "cabinet",s."batterySn",s."amountKobo",s."paymentStatus",s."status",s."updatedAt",u."firstName",u."lastName",u."phone" FROM "swap_purchases" s JOIN "swap_cabinets" c ON c."id"=s."cabinetId" JOIN "users" u ON u."id"=s."userId" WHERE (${!search} OR s."id" ILIKE ${'%'+search+'%'}) ORDER BY s."updatedAt" DESC OFFSET ${(page-1)*size} LIMIT ${size}`;
 const totalRows=await prisma.$queryRaw<{count:bigint}[]>`SELECT COUNT(*)::bigint AS "count" FROM "swap_purchases" s WHERE (${!search} OR s."id" ILIKE ${'%'+search+'%'})`;
 return NextResponse.json({data:rows.map(row=>({id:row.id,riderName:`${row.firstName} ${row.lastName}`,phone:row.phone,station:row.cabinet,cabinetId:row.cabinetId,batterySn:row.batterySn,amountKobo:row.amountKobo,paymentStatus:row.paymentStatus,status:row.status,updatedAt:row.updatedAt})),page,size,total:Number(totalRows[0]?.count||0)});
});
