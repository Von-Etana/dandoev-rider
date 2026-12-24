import {createHmac} from 'node:crypto';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {NextRequest} from 'next/server';
const db=vi.hoisted(()=>({command:vi.fn(),transition:vi.fn(),asset:vi.fn(),audit:vi.fn()}));
const ops=vi.hoisted(()=>({fleetEvent:vi.fn(),upsertFleetAlert:vi.fn(),resolveFleetAlert:vi.fn()}));
vi.mock('@/lib/fleet-operations',()=>ops);
vi.mock('@/lib/prisma',()=>{const tx={$queryRaw:vi.fn(),vehicleCommand:{findUnique:db.command,updateMany:db.transition},vehicleAsset:{update:db.asset},auditLog:{create:db.audit}};return {default:{...tx,$transaction:async(callback:(value:typeof tx)=>unknown)=>callback(tx)}}});
import {POST} from '@/app/api/internal/omni/commands/route';
const secret='test-panel-signing-secret-long-enough';
function request(status:string){const timestamp=String(Date.now()),body=JSON.stringify({id:'command',status});return new NextRequest('http://localhost/api/internal/omni/commands',{method:'POST',body,headers:{'x-omni-timestamp':timestamp,'x-omni-signature':createHmac('sha256',secret).update(`${timestamp}.${body}`).digest('hex')}})}
beforeEach(()=>{process.env.OMNI_INGEST_SECRET=secret;for(const fn of Object.values(db))fn.mockReset();db.command.mockResolvedValue({id:'command',assetId:'asset',riderId:'staff',operation:'disable_panel_button',status:'dispatched',expiresAt:new Date(Date.now()+30000)});db.transition.mockResolvedValue({count:1})});
afterEach(()=>{delete process.env.OMNI_INGEST_SECRET});
it('persists the confirmed panel state and audits its device outcome atomically',async()=>{expect((await (await POST(request('applied'))).json()).accepted).toBe(true);expect(db.asset).toHaveBeenCalledWith({where:{id:'asset'},data:{panelButtonState:'disabled',panelButtonConfirmedAt:expect.any(Date)}});expect(db.audit).toHaveBeenCalled()});
it('unknown outcomes never overwrite confirmed panel state',async()=>{await POST(request('unknown'));expect(db.asset).not.toHaveBeenCalled();expect(db.audit).toHaveBeenCalled()});
it('duplicate transitions never update the panel state or repeat the audit',async()=>{db.transition.mockResolvedValue({count:0});expect((await (await POST(request('applied'))).json()).accepted).toBe(false);expect(db.asset).not.toHaveBeenCalled();expect(db.audit).not.toHaveBeenCalled()});
