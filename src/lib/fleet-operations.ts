import {randomUUID} from 'node:crypto';
import {Prisma} from '@prisma/client';
import prisma from '@/lib/prisma';

export const fleetThresholds={
 offlineMinutes:Math.max(2,Number(process.env.FLEET_OFFLINE_MINUTES)||10),
 lowBatteryPercent:Math.max(1,Number(process.env.FLEET_LOW_BATTERY_PERCENT)||25),
 cabinetOfflineMinutes:Math.max(2,Number(process.env.FLEET_CABINET_OFFLINE_MINUTES)||15),
 maintenanceOverdueHours:Math.max(1,Number(process.env.FLEET_MAINTENANCE_OVERDUE_HOURS)||48),
};

export async function fleetEvent(input:{assetId?:string;cabinetId?:string;kind:string;source:string;sourceId:string;occurredAt:Date;details?:Record<string,unknown>}){
 await prisma.fleetEvent.createMany({data:[{id:randomUUID(),assetId:input.assetId,cabinetId:input.cabinetId,kind:input.kind,source:input.source,sourceId:input.sourceId,occurredAt:input.occurredAt,details:(input.details??{}) as Prisma.InputJsonValue}],skipDuplicates:true});
}

export async function upsertFleetAlert(input:{dedupeKey:string;assetId?:string;cabinetId?:string;kind:string;severity:'warning'|'critical';title:string}){
 const now=new Date();
 const previous=await prisma.fleetAlert.findUnique({where:{dedupeKey:input.dedupeKey},select:{status:true}});
 const alert=await prisma.fleetAlert.upsert({where:{dedupeKey:input.dedupeKey},create:{id:randomUUID(),...input,firstSeenAt:now,lastSeenAt:now},update:{...input,lastSeenAt:now,...(previous?.status==='resolved'?{status:'open',resolvedAt:null,acknowledgedAt:null}:{})}});
 const kind=input.kind==='low_battery'?'battery_replacement':input.kind.startsWith('cabinet_')?'cabinet_service':input.kind==='maintenance_overdue'?'maintenance':'recovery';
 await prisma.fleetTask.upsert({where:{alertId:alert.id},create:{id:randomUUID(),alertId:alert.id,assetId:input.assetId,cabinetId:input.cabinetId,kind,title:input.title,priority:input.severity==='critical'?'urgent':'high',createdBy:'system'},update:{}});
}

export async function resolveFleetAlert(dedupeKey:string){
 await prisma.fleetAlert.updateMany({where:{dedupeKey,status:{not:'resolved'}},data:{status:'resolved',resolvedAt:new Date()}});
}

export async function evaluateTelemetryAlert(assetId:string,input:{batteryPercent:number|null;lockState:string;speedKmh:number|null;observedAt:Date}){
 const batteryKey=`bike:${assetId}:low_battery`;
 if(input.batteryPercent!=null&&input.batteryPercent<fleetThresholds.lowBatteryPercent)await upsertFleetAlert({dedupeKey:batteryKey,assetId,kind:'low_battery',severity:'warning',title:`Battery below ${fleetThresholds.lowBatteryPercent}%`});
 else if(input.batteryPercent!=null)await resolveFleetAlert(batteryKey);
 const movementKey=`bike:${assetId}:unexpected_movement`;
 if(input.lockState==='locked'&&input.speedKmh!=null&&input.speedKmh>2)await upsertFleetAlert({dedupeKey:movementKey,assetId,kind:'unexpected_movement',severity:'critical',title:'Movement reported while locked'});
 else if(input.speedKmh!=null)await resolveFleetAlert(movementKey);
 if(Date.now()-input.observedAt.getTime()<=fleetThresholds.offlineMinutes*60000)await resolveFleetAlert(`bike:${assetId}:offline`);
}
