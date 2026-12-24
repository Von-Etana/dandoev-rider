import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {googleMapsKey,getSetting} from '@/lib/integration-settings';
import {fleetRoles} from '@/lib/fleet-api';
import {fleetThresholds} from '@/lib/fleet-operations';
import prisma from '@/lib/prisma';
export const GET=withRoles(fleetRoles,async()=>{
 try{
  const [maps,omni,stationRows,tiers,paystack]=await Promise.all([googleMapsKey('browser'),getSetting('OMNI_INGEST_SECRET'),prisma.$queryRaw<{id:string;name:string;onlineStatus:number}[]>`SELECT "id","name","onlineStatus" FROM "swap_cabinets" ORDER BY "name"`,prisma.$queryRaw<{id:string;name:string;categoryId:number;minSoc:number;maxSoc:number;priceKobo:number;enabled:boolean}[]>`SELECT p."id",c."name",p."categoryId",p."minSoc",p."maxSoc",p."priceKobo",p."enabled" FROM "swap_price_tiers" p JOIN "swap_cabinets" c ON c."id"=p."cabinetId" ORDER BY c."name",p."categoryId",p."minSoc"`,getSetting('PAYSTACK_SECRET_KEY')]);
  return NextResponse.json({data:{integrations:{googleMaps:!!maps,omniIngestion:!!omni,paystack:!!paystack,yunkuStations:stationRows.length>0,swapCheckoutReady:false},stations:stationRows,pricing:tiers,automation:{offlineMinutes:fleetThresholds.offlineMinutes,lowBatteryPercent:fleetThresholds.lowBatteryPercent,cabinetOfflineMinutes:fleetThresholds.cabinetOfflineMinutes,maintenanceOverdueHours:fleetThresholds.maintenanceOverdueHours}}});
 }catch{return NextResponse.json({error:'Fleet settings are unavailable; check the operations migration and integrations.'},{status:503})}
});
