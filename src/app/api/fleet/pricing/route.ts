import {randomUUID} from 'node:crypto';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {withRoles} from '@/lib/api-handler';
import {invalid} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';

const roles=['super_admin','operations_admin','finance_admin'];
const schema=z.object({cabinetId:z.string().min(1).max(100),categoryId:z.number().int().nonnegative(),lowPriceKobo:z.number().int().positive(),highPriceKobo:z.number().int().positive()});
export const GET=withRoles(roles,async()=>{const data=await prisma.$queryRaw<{id:string;cabinetId:string;name:string;categoryId:number;minSoc:number;maxSoc:number;priceKobo:number;enabled:boolean}[]>`SELECT p."id",p."cabinetId",c."name",p."categoryId",p."minSoc",p."maxSoc",p."priceKobo",p."enabled" FROM "swap_price_tiers" p JOIN "swap_cabinets" c ON c."id"=p."cabinetId" ORDER BY c."name",p."categoryId",p."minSoc"`;return NextResponse.json({data})});
export const POST=withRoles(roles,async(request,ctx)=>{
 const parsed=schema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return invalid('Select a station and category, then enter two positive prices in kobo.');
 const v=parsed.data;
 try{const result=await prisma.$transaction(async tx=>{
  const cabinets=await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "swap_cabinets" WHERE "id"=${v.cabinetId} FOR UPDATE`;
  if(!cabinets.length)return 'missing';
  const existing=await tx.$queryRaw<{id:string;minSoc:number;maxSoc:number;priceKobo:number;enabled:boolean}[]>`SELECT "id","minSoc","maxSoc","priceKobo","enabled" FROM "swap_price_tiers" WHERE "cabinetId"=${v.cabinetId} AND "categoryId"=${v.categoryId} FOR UPDATE`;
  if(existing.length){if(existing.length!==2||!existing.some(t=>t.minSoc===0&&t.maxSoc===23)||!existing.some(t=>t.minSoc===24&&t.maxSoc===100))return 'conflict';const old=existing.map(t=>({id:t.id,minSoc:t.minSoc,maxSoc:t.maxSoc,priceKobo:t.priceKobo,enabled:t.enabled}));await tx.$executeRaw`UPDATE "swap_price_tiers" SET "priceKobo"=CASE WHEN "minSoc"=0 THEN ${v.lowPriceKobo} ELSE ${v.highPriceKobo} END,"enabled"=true WHERE "cabinetId"=${v.cabinetId} AND "categoryId"=${v.categoryId}`;await tx.auditLog.create({data:{userId:ctx.user.sub,action:'swap_pricing_updated',resource:'swap_price_tiers',details:JSON.stringify({cabinetId:v.cabinetId,categoryId:v.categoryId,old,lowPriceKobo:v.lowPriceKobo,highPriceKobo:v.highPriceKobo})}});return 'updated'}
  const lowId=randomUUID(),highId=randomUUID();
  await tx.$executeRaw`INSERT INTO "swap_price_tiers" ("id","cabinetId","categoryId","minSoc","maxSoc","priceKobo","enabled") VALUES (${lowId},${v.cabinetId},${v.categoryId},0,23,${v.lowPriceKobo},true),(${highId},${v.cabinetId},${v.categoryId},24,100,${v.highPriceKobo},true)`;
  await tx.auditLog.create({data:{userId:ctx.user.sub,action:'swap_pricing_created',resource:'swap_price_tiers',details:JSON.stringify({cabinetId:v.cabinetId,categoryId:v.categoryId,lowId,highId,lowPriceKobo:v.lowPriceKobo,highPriceKobo:v.highPriceKobo})}});
  return 'created';
 });if(result==='missing')return NextResponse.json({error:'Station not found.'},{status:404});if(result==='conflict')return NextResponse.json({error:'Existing tiers use different boundaries. Reconcile them before changing prices.'},{status:409});return NextResponse.json({data:{cabinetId:v.cabinetId,categoryId:v.categoryId,action:result}},{status:result==='created'?201:200})}catch{return NextResponse.json({error:'Pricing could not be saved. Check the swap pricing migration.'},{status:503})}
});
