import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import prisma from '@/lib/prisma';

export const GET=withRoles(['super_admin','operations_admin'],async()=>{
 try{
  const [stations,maintenance,swaps,openAlerts,openTasks,pendingTrips,swapExceptions]=await Promise.all([
   prisma.$queryRaw<Array<{id:string;name:string;address:string;enabled:boolean;onlineStatus:number;available:number;syncedAt:Date|null;ports:unknown}>>`SELECT "id","name","address","enabled","onlineStatus","available","syncedAt","ports" FROM "swap_cabinets" ORDER BY "name"`,
   prisma.$queryRaw<Array<{id:string;serialNumber:string;title:string;status:string;createdAt:Date}>>`SELECT m."id",a."serialNumber",m."title",m."status",m."createdAt" FROM "vehicle_maintenance_cases" m JOIN "vehicle_assets" a ON a."id"=m."assetId" ORDER BY m."createdAt" DESC LIMIT 100`
   ,prisma.$queryRaw<Array<{id:string;cabinetId:string;amountKobo:number;status:string;paymentStatus:string;createdAt:Date}>>`SELECT "id","cabinetId","amountKobo","status","paymentStatus","createdAt" FROM "swap_purchases" ORDER BY "createdAt" DESC LIMIT 100`,
   prisma.fleetAlert.count({where:{status:{not:'resolved'}}}),prisma.fleetTask.count({where:{status:{in:['open','in_progress']}}}),prisma.fleetTrip.count({where:{source:{startsWith:'rider_reported'}}}),prisma.$queryRaw<{count:bigint}[]>`SELECT COUNT(*)::bigint AS "count" FROM "swap_purchases" WHERE "status" NOT IN ('completed','dispensed','cancelled','refunded') OR "paymentStatus" NOT IN ('paid','success','succeeded')`
  ]);
  return NextResponse.json({success:true,data:{stations,maintenance,swaps,openAlerts,openTasks,pendingTrips,swapExceptions:Number(swapExceptions[0]?.count||0)}});
 }catch{return NextResponse.json({success:false,error:'Ride operations data is unavailable'},{status:503})}
});
