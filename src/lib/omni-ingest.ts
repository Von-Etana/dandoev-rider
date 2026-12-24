import {createHmac,timingSafeEqual} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import prisma from '@/lib/prisma';

export function authorizedOmniRequest(request:NextRequest,raw:string){
 const secret=process.env.OMNI_INGEST_SECRET,timestamp=request.headers.get('x-omni-timestamp')||'',signature=request.headers.get('x-omni-signature')||'';
 if(!secret||secret.length<32||!/^\d{13}$/.test(timestamp)||Math.abs(Date.now()-Number(timestamp))>300000||!/^[a-f0-9]{64}$/i.test(signature))return false;
 return timingSafeEqual(createHmac('sha256',secret).update(`${timestamp}.${raw}`).digest(),Buffer.from(signature,'hex'));
}

export async function verifiedOmniEvent(request:NextRequest):Promise<{body:unknown;assetId:string}|NextResponse>{
 const secret=process.env.OMNI_INGEST_SECRET;
 const timestamp=request.headers.get('x-omni-timestamp')||'';
 const signature=request.headers.get('x-omni-signature')||'';
 if(!secret||secret.length<32)return NextResponse.json({error:'OMNI ingest unavailable'},{status:503});
 const sent=Number(timestamp);
 if(!/^\d{13}$/.test(timestamp)||Math.abs(Date.now()-sent)>300000||!/^[a-f0-9]{64}$/i.test(signature))return NextResponse.json({error:'Invalid signature'},{status:401});
 if(Number(request.headers.get('content-length')||0)>4096)return NextResponse.json({error:'Event too large'},{status:413});
 const raw=await request.text();
 if(raw.length>4096)return NextResponse.json({error:'Event too large'},{status:413});
 const expected=createHmac('sha256',secret).update(`${timestamp}.${raw}`).digest();
 if(!timingSafeEqual(expected,Buffer.from(signature,'hex')))return NextResponse.json({error:'Invalid signature'},{status:401});
 let body:unknown;
 try{body=JSON.parse(raw)}catch{return NextResponse.json({error:'Invalid JSON'},{status:400})}
 if(!body||typeof body!=='object'||!('imei' in body)||typeof body.imei!=='string'||!/^\d{15}$/.test(body.imei))return NextResponse.json({error:'Invalid device IMEI'},{status:400});
 const asset=await prisma.vehicleAsset.findUnique({where:{imei:body.imei}});
 if(!asset||['retired','disabled'].includes(asset.status))return NextResponse.json({error:'Device not registered'},{status:403});
 return {body,assetId:asset.id};
}
