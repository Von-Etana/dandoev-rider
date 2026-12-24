import {randomUUID} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import prisma from '@/lib/prisma';
import {verifiedOmniEvent} from '@/lib/omni-ingest';
import {fleetEvent} from '@/lib/fleet-operations';

const input=z.object({imei:z.string(),externalId:z.string().min(1).max(120),riderId:z.string().max(100).optional(),startedAt:z.iso.datetime(),endedAt:z.iso.datetime().optional(),distanceKm:z.number().min(0).max(10000).optional()});
export async function POST(request:NextRequest){
 const verified=await verifiedOmniEvent(request);if(verified instanceof NextResponse)return verified;
 const parsed=input.safeParse(verified.body);if(!parsed.success)return NextResponse.json({error:'Invalid trip'},{status:400});
 const value=parsed.data,start=new Date(value.startedAt),end=value.endedAt?new Date(value.endedAt):null;
 if(start.getTime()>Date.now()+300000||end&&(end<start||end.getTime()>Date.now()+300000))return NextResponse.json({error:'Invalid trip times'},{status:400});
 const existing=await prisma.fleetTrip.findUnique({where:{externalId:value.externalId}});
 if(existing&&existing.assetId!==verified.assetId)return NextResponse.json({error:'Trip ID belongs to another bike'},{status:409});
 if(existing&&(existing.startedAt.getTime()!==start.getTime()||existing.endedAt&&end&&existing.endedAt.getTime()!==end.getTime()))return NextResponse.json({error:'Conflicting trip record'},{status:409});
 const trip=await prisma.fleetTrip.upsert({where:{externalId:value.externalId},create:{id:randomUUID(),externalId:value.externalId,assetId:verified.assetId,riderId:value.riderId,startedAt:start,endedAt:end,distanceKm:value.distanceKm,source:'omni-gateway'},update:{endedAt:end??undefined,distanceKm:value.distanceKm}});
 await fleetEvent({assetId:verified.assetId,kind:end?'trip_completed':'trip_started',source:'omni-gateway',sourceId:`trip:${trip.id}:${end?'completed':'started'}`,occurredAt:end??start,details:{tripId:trip.id,distanceKm:value.distanceKm??null}});
 return NextResponse.json({accepted:true});
}
