import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import prisma from '@/lib/prisma';
import {verifiedOmniEvent} from '@/lib/omni-ingest';
import {fleetEvent,evaluateTelemetryAlert} from '@/lib/fleet-operations';

const input=z.object({imei:z.string(),lockState:z.enum(['locked','unlocked','unknown']),batteryPercent:z.number().int().min(0).max(100).nullable(),iotVoltage:z.number().nonnegative().nullable(),signal:z.number().int().nonnegative().nullable(),charging:z.boolean().nullable(),observedAt:z.iso.datetime(),speedKmh:z.number().nonnegative().nullable().optional(),distanceKm:z.number().nonnegative().nullable().optional(),source:z.enum(['q0','h0','s6']).optional()});
export async function POST(request:NextRequest){
 const event=await verifiedOmniEvent(request);if(event instanceof NextResponse)return event;
 const parsed=input.safeParse(event.body);if(!parsed.success)return NextResponse.json({error:'Invalid telemetry'},{status:400});
 const value=parsed.data,observedAt=new Date(value.observedAt);
 if(observedAt.getTime()>Date.now()+300000)return NextResponse.json({error:'Future observation'},{status:400});
 await prisma.vehicleTelemetry.upsert({where:{assetId_observedAt:{assetId:event.assetId,observedAt}},create:{assetId:event.assetId,lockState:value.lockState,batteryPercent:value.batteryPercent,iotVoltage:value.iotVoltage,signal:value.signal,charging:value.charging,speedKmh:value.speedKmh??null,distanceKm:value.distanceKm??null,source:value.source??null,observedAt},update:{}});
 await fleetEvent({assetId:event.assetId,kind:'telemetry',source:'omni',sourceId:`telemetry:${event.assetId}:${observedAt.toISOString()}`,occurredAt:observedAt,details:{lockState:value.lockState,batteryPercent:value.batteryPercent,speedKmh:value.speedKmh??null}});
 const latest=await prisma.vehicleTelemetry.findFirst({where:{assetId:event.assetId},orderBy:{observedAt:'desc'},select:{observedAt:true}});
 if(latest?.observedAt.getTime()===observedAt.getTime())await evaluateTelemetryAlert(event.assetId,{batteryPercent:value.batteryPercent,lockState:value.lockState,speedKmh:value.speedKmh??null,observedAt});
 return NextResponse.json({accepted:true});
}
