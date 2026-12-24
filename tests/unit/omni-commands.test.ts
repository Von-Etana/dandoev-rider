import {createHmac} from 'node:crypto';
import {beforeEach,afterEach,describe,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';

const db=vi.hoisted(()=>({updateMany:vi.fn(),findMany:vi.fn(),findUnique:vi.fn(),heartbeat:vi.fn(),assignment:vi.fn(),asset:vi.fn(),user:vi.fn()}));
vi.mock('@/lib/prisma',()=>{const tx={$queryRaw:vi.fn(),vehicleAsset:{findUnique:db.asset},vehicleTelemetry:{findFirst:db.heartbeat},user:{findUnique:db.user},vehicleCommand:{updateMany:db.updateMany,findMany:db.findMany,findUnique:db.findUnique}};return {default:{...tx,$transaction:async(callback:Function)=>callback(tx)}}});
import {GET,POST} from '@/app/api/internal/omni/commands/route';

const secret='test-omni-secret-with-at-least-thirty-two-characters';
function request(method:'GET'|'POST',body='',valid=true){const timestamp=String(Date.now());return new NextRequest('http://localhost/api/internal/omni/commands?imeis=123456789012345',{method,body:method==='POST'?body:undefined,headers:{'x-omni-timestamp':timestamp,'x-omni-signature':valid?createHmac('sha256',secret).update(`${timestamp}.${body}`).digest('hex'):'0'.repeat(64)}})}
describe('OMNI command gateway boundary',()=>{
 beforeEach(()=>{process.env.OMNI_INGEST_SECRET=secret;delete process.env.OMNI_REMOTE_UNLOCK_ENABLED;for(const fn of Object.values(db))fn.mockReset();db.updateMany.mockResolvedValue({count:1});db.findMany.mockResolvedValue([]);db.asset.mockResolvedValue(null);db.user.mockResolvedValue(null)});
 afterEach(()=>{delete process.env.OMNI_INGEST_SECRET;delete process.env.OMNI_REMOTE_UNLOCK_ENABLED});
 it('rejects unsigned polling',async()=>{expect((await GET(request('GET','',false))).status).toBe(401)});
 it('returns no commands while remote unlock is disabled',async()=>{const response=await GET(request('GET'));expect((await response.json()).data).toEqual([]);expect(db.findMany).not.toHaveBeenCalled()});
 it('does not claim a bike whose record is unavailable',async()=>{process.env.OMNI_REMOTE_UNLOCK_ENABLED='true';db.findMany.mockResolvedValue([{id:'command-1',assetId:'asset-1',riderId:'rider-1',operation:'unlock',status:'requested',actor:1,sequence:7,reason:null,expiresAt:new Date(Date.now()+30000),asset:{imei:'123456789012345'}}]);db.heartbeat.mockResolvedValue({id:'heartbeat-1'});db.assignment.mockResolvedValue(null);const response=await GET(request('GET'));expect((await response.json()).data).toEqual([]);expect(db.updateMany).not.toHaveBeenCalled()});
 it('refuses dispatch when remote unlock has been disabled',async()=>{db.findUnique.mockResolvedValue({id:'command-1',status:'queued',expiresAt:new Date(Date.now()+30000)});const response=await POST(request('POST',JSON.stringify({id:'command-1',status:'dispatched'})));expect((await response.json()).accepted).toBe(false);expect(db.updateMany).not.toHaveBeenCalled()});
});
