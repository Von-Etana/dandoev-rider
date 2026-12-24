import {createHmac} from 'node:crypto';
import {beforeEach,afterEach,describe,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';

const db=vi.hoisted(()=>({findUnique:vi.fn(),upsert:vi.fn()}));
const ops=vi.hoisted(()=>({fleetEvent:vi.fn(),evaluateTelemetryAlert:vi.fn()}));
vi.mock('@/lib/fleet-operations',()=>ops);
vi.mock('@/lib/prisma',()=>({default:{vehicleAsset:{findUnique:db.findUnique},vehiclePosition:{upsert:db.upsert},vehicleTelemetry:{upsert:db.upsert}}}));
import {POST as postPosition} from '@/app/api/internal/omni/position/route';
import {POST as postTelemetry} from '@/app/api/internal/omni/telemetry/route';

const secret='test-omni-secret-with-at-least-thirty-two-characters';
function signedRequest(path:string,body:unknown,signature?:string){
 const raw=JSON.stringify(body),timestamp=String(Date.now());
 return new NextRequest(`http://localhost${path}`,{method:'POST',body:raw,headers:{'content-type':'application/json','x-omni-timestamp':timestamp,'x-omni-signature':signature??createHmac('sha256',secret).update(`${timestamp}.${raw}`).digest('hex')}});
}
const fix={imei:'123456789012345',latitude:9.08,longitude:7.45,estimated:false,satellites:7,hdop:1.2,observedAt:'2026-12-12T12:00:00.000Z'};
describe('signed OMNI ingest',()=>{
 beforeEach(()=>{process.env.OMNI_INGEST_SECRET=secret;db.findUnique.mockReset();db.upsert.mockReset();ops.fleetEvent.mockReset();ops.evaluateTelemetryAlert.mockReset();db.findUnique.mockResolvedValue({id:'asset-1',status:'active'});db.upsert.mockResolvedValue({})});
 afterEach(()=>{delete process.env.OMNI_INGEST_SECRET});
 it('rejects altered signatures before device lookup',async()=>{const response=await postPosition(signedRequest('/api/internal/omni/position',fix,'0'.repeat(64)));expect(response.status).toBe(401);expect(db.findUnique).not.toHaveBeenCalled()});
 it('rejects an unregistered device',async()=>{db.findUnique.mockResolvedValue(null);const response=await postPosition(signedRequest('/api/internal/omni/position',fix));expect(response.status).toBe(403);expect(db.upsert).not.toHaveBeenCalled()});
 it('stores positions by device and observation time for retry safety',async()=>{const request=()=>signedRequest('/api/internal/omni/position',fix);expect((await postPosition(request())).status).toBe(200);expect((await postPosition(request())).status).toBe(200);expect(db.upsert).toHaveBeenCalledTimes(2);expect(db.upsert.mock.calls[0][0].where.assetId_observedAt.assetId).toBe('asset-1');expect(ops.fleetEvent.mock.calls[0][0].sourceId).toBe(ops.fleetEvent.mock.calls[1][0].sourceId)});
 it('validates telemetry values',async()=>{const response=await postTelemetry(signedRequest('/api/internal/omni/telemetry',{imei:fix.imei,lockState:'locked',batteryPercent:120,iotVoltage:48,signal:20,charging:false,observedAt:fix.observedAt}));expect(response.status).toBe(400);expect(db.upsert).not.toHaveBeenCalled()});
});
