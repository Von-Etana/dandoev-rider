import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {pageParams} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';
export const GET=withRoles(['super_admin','finance_admin'],async request=>{
 const {page,size}=pageParams(request);
 const search=request.nextUrl.searchParams.get('search')?.trim()||'';
 const where=search?{OR:[{id:{contains:search,mode:'insensitive' as const}},{providerRef:{contains:search,mode:'insensitive' as const}}]}:{};
 const transactions=await prisma.paymentTransaction.findMany({where,orderBy:{createdAt:'desc'},skip:(page-1)*size,take:size,include:{user:{select:{firstName:true,lastName:true}}}});
 const total=await prisma.paymentTransaction.count({where});
 const ledger=await prisma.ledgerEntry.findMany({where:{account:'wallet_main'},orderBy:{createdAt:'desc'},take:50});
 const swaps=await prisma.$queryRaw<{id:string;userId:string;firstName:string;lastName:string;cabinet:string;batterySn:string;amountKobo:number;paymentStatus:string;status:string;createdAt:Date;updatedAt:Date}[]>`SELECT s."id",s."userId",u."firstName",u."lastName",c."name" AS "cabinet",s."batterySn",s."amountKobo",s."paymentStatus",s."status",s."createdAt",s."updatedAt" FROM "swap_purchases" s JOIN "users" u ON u."id"=s."userId" JOIN "swap_cabinets" c ON c."id"=s."cabinetId" WHERE (${!search} OR s."id" ILIKE ${'%'+search+'%'}) ORDER BY s."createdAt" DESC LIMIT ${size}`;
 return NextResponse.json({data:transactions.map(item=>({id:item.id,riderName:`${item.user.firstName} ${item.user.lastName}`,kind:(item.metadata as Record<string,string>|null)?.purpose||(item.orderId?'bike_order':item.repaymentId?'loan_repayment':'payment'),provider:item.provider,status:item.status,amount:Number(item.amount),currency:item.currency,providerRef:item.providerRef,createdAt:item.createdAt})),ledger:ledger.map(item=>({id:item.id,groupId:item.groupId,reference:item.reference,details:item.details,debit:Number(item.debit),credit:Number(item.credit),createdAt:item.createdAt})),swaps:swaps.map(item=>({id:item.id,riderName:`${item.firstName} ${item.lastName}`,cabinet:item.cabinet,batterySn:item.batterySn,amountKobo:item.amountKobo,paymentStatus:item.paymentStatus,status:item.status,createdAt:item.createdAt,updatedAt:item.updatedAt})),page,size,total});
});
