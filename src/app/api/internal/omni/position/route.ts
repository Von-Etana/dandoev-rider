import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import prisma from '@/lib/prisma';
import {verifiedOmniEvent} from '@/lib/omni-ingest';
import {fleetEvent} from '@/lib/fleet-operations';

const input=z.object({imei:z.string(),latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),observedAt:z.iso.datetime(),estimated:z.boolean(),satellites:z.number().int().nonnegative().nullable(),hdop:z.number().nonnegative().nullable()});
export async function POST(request:NextRequest){
 const event=await verifiedOmniEvent(request);if(event instanceof NextResponse)return event;
 const parsed=input.safeParse(event.body);if(!parsed.success)return NextResponse.json({error:'Invalid position'},{status:400});
 const value=parsed.data,observedAt=new Date(value.observedAt);
 if(observedAt.getTime()>Date.now()+300000)return NextResponse.json({error:'Future observation'},{status:400});
 await prisma.vehiclePosition.upsert({where:{assetId_observedAt:{assetId:event.assetId,observedAt}},create:{assetId:event.assetId,latitude:value.latitude,longitude:value.longitude,estimated:value.estimated,satellites:value.satellites,hdop:value.hdop,observedAt},update:{}});
 await fleetEvent({assetId:event.assetId,kind:'position',source:'omni',sourceId:`position:${event.assetId}:${observedAt.toISOString()}`,occurredAt:observedAt,details:{latitude:value.latitude,longitude:value.longitude,estimated:value.estimated}});
 return NextResponse.json({accepted:true});
}
