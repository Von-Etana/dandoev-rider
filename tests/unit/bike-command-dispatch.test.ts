import {afterEach,describe,expect,it,vi} from 'vitest';
import type {Prisma} from '@prisma/client';
import {dispatchEligibility} from '@/lib/bike-command-dispatch';
const asset={imei:'123456789123456',status:'active',firmwareVersion:'bench-1',unlockBlockedAt:null,accessCapabilities:{firmwareVersion:'bench-1',lock:true,unlock:true,panelButton:true,stationary:true,verifiedBy:'admin',verifiedAt:'2026-12-14'}};
function database(role='operations_admin',blocked=false){return {vehicleAsset:{findUnique:vi.fn().mockResolvedValue({...asset,unlockBlockedAt:blocked?new Date():null})},vehicleTelemetry:{findFirst:vi.fn().mockResolvedValue({observedAt:new Date(),speedKmh:0,source:'s6'})},user:{findUnique:vi.fn().mockResolvedValue({role})},vehicleCommand:{findFirst:vi.fn().mockResolvedValue({actor:1,sequence:4})}}}
const command={assetId:'asset',riderId:'staff',operation:'unlock',expiresAt:new Date(Date.now()+30000)};
describe('dispatch authorization recheck',()=>{
 afterEach(()=>{delete process.env.OMNI_REMOTE_UNLOCK_ENABLED;delete process.env.OMNI_REMOTE_LOCK_ENABLED});
 it('refuses staff whose role was removed',async()=>{process.env.OMNI_REMOTE_UNLOCK_ENABLED='true';expect(await dispatchEligibility(database('customer') as unknown as Prisma.TransactionClient,command)).toHaveProperty('error')});
 it('refuses an admin unlock block added after creation',async()=>{process.env.OMNI_REMOTE_UNLOCK_ENABLED='true';expect(await dispatchEligibility(database('operations_admin',true) as unknown as Prisma.TransactionClient,command)).toHaveProperty('error','Unlock is blocked by an administrator')});
 it('requires original unlock correlation before locking',async()=>{process.env.OMNI_REMOTE_LOCK_ENABLED='true';const tx=database();tx.vehicleCommand.findFirst.mockResolvedValue(null);expect(await dispatchEligibility(tx as unknown as Prisma.TransactionClient,{...command,operation:'lock'})).toHaveProperty('error','No confirmed unlock session')});
 it('rejects expired commands',async()=>{process.env.OMNI_REMOTE_UNLOCK_ENABLED='true';expect(await dispatchEligibility(database() as unknown as Prisma.TransactionClient,{...command,expiresAt:new Date(Date.now()-1)})).toHaveProperty('error','Command expired')});
});
