import {beforeEach,expect,it,vi} from 'vitest';
const db=vi.hoisted(()=>({findUnique:vi.fn(),upsertAlert:vi.fn(),upsertTask:vi.fn(),resolve:vi.fn()}));
vi.mock('@/lib/prisma',()=>({default:{fleetAlert:{findUnique:db.findUnique,upsert:db.upsertAlert,updateMany:db.resolve},fleetTask:{upsert:db.upsertTask}}}));
import {upsertFleetAlert,evaluateTelemetryAlert} from '@/lib/fleet-operations';
beforeEach(()=>{for(const mock of Object.values(db))mock.mockReset();db.upsertAlert.mockResolvedValue({id:'alert-1'});db.upsertTask.mockResolvedValue({})});
it('preserves acknowledgement and deduplicates the staff task',async()=>{
 db.findUnique.mockResolvedValue({status:'acknowledged'});
 await upsertFleetAlert({dedupeKey:'bike:1:low_battery',assetId:'1',kind:'low_battery',severity:'warning',title:'Low battery'});
 expect(db.upsertAlert.mock.calls[0][0].update.status).toBeUndefined();
 expect(db.upsertTask.mock.calls[0][0].where.alertId).toBe('alert-1');
});
it('does not clear an offline alert from a delayed telemetry sample',async()=>{
 db.findUnique.mockResolvedValue(null);
 await evaluateTelemetryAlert('1',{batteryPercent:80,lockState:'locked',speedKmh:0,observedAt:new Date(Date.now()-3600000)});
 expect(db.resolve).not.toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({dedupeKey:'bike:1:offline'})}));
});
