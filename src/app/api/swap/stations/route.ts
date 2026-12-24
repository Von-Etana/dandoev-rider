import {NextResponse} from 'next/server';
import {withAuth} from '@/lib/api-handler';
import {ensureSwapTables} from '@/lib/swap-service';
import prisma from '@/lib/prisma';

type Station={id:string;deviceCode:string;name:string;address:string;hours:string;priceKobo:number|null;latitude:number|null;longitude:number|null;available:number;onlineStatus:number;syncedAt:Date|null;tieredPricing:boolean};
export const GET=withAuth(async(_request,ctx)=>{
 await ensureSwapTables();
 const user=await prisma.user.findUnique({where:{id:ctx.user.sub},select:{role:true}});
 if(user?.role!=='customer')return NextResponse.json({error:'Rider account required.'},{status:403});
 try{const rows=await prisma.$queryRaw<Station[]>`SELECT c."id",c."deviceCode",c."name",c."address",c."hours",c."priceKobo",c."latitude",c."longitude",c."available",c."onlineStatus",c."syncedAt",EXISTS(SELECT 1 FROM "swap_price_tiers" t WHERE t."cabinetId"=c."id" AND t."enabled"=true) AS "tieredPricing" FROM "swap_cabinets" c WHERE c."enabled"=true ORDER BY c."name"`;
 return NextResponse.json({data:rows.map(row=>({...row,onlineStatus:row.syncedAt&&Date.now()-row.syncedAt.getTime()<600000?row.onlineStatus:0,available:row.syncedAt&&Date.now()-row.syncedAt.getTime()<600000?row.available:null}))});}catch{return NextResponse.json({error:'Swap station records are unavailable. Please try again later.'},{status:503})}
});
