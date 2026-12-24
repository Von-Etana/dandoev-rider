import {afterEach,describe,it,expect} from 'vitest';
import {accessPolicy} from '@/lib/bike-access-policy';
const now=Date.now();
const asset={imei:'123456789123456',status:'active',firmwareVersion:'bench-1',unlockBlockedAt:null,accessCapabilities:{firmwareVersion:'bench-1',lock:true,unlock:true,panelButton:true,stationary:true,verifiedBy:'admin',verifiedAt:'2026-12-14'}};
const telemetry={observedAt:new Date(now-100),speedKmh:0,source:'s6'};
describe('admin bike access policy',()=>{
 afterEach(()=>{for(const flag of ['OMNI_REMOTE_UNLOCK_ENABLED','OMNI_REMOTE_LOCK_ENABLED','OMNI_PANEL_BUTTON_ENABLED'])delete process.env[flag]});
 it('defaults controls to disabled',()=>expect(accessPolicy('unlock',asset,telemetry,now)).toContain('disabled'));
 it('rejects unverified firmware',()=>{process.env.OMNI_PANEL_BUTTON_ENABLED='true';expect(accessPolicy('enable_panel_button',{...asset,firmwareVersion:'other'},telemetry,now)).toContain('not verified')});
 it('requires stationary proof for disable and lock',()=>{process.env.OMNI_PANEL_BUTTON_ENABLED='true';process.env.OMNI_REMOTE_LOCK_ENABLED='true';for(const operation of ['lock','disable_panel_button'] as const){expect(accessPolicy(operation,asset,{...telemetry,speedKmh:2},now)).toContain('stationary');expect(accessPolicy(operation,asset,{...telemetry,observedAt:new Date(now-6000)},now)).toContain('stationary');expect(accessPolicy(operation,asset,telemetry,now)).toBeNull()}});
 it('rejects stale or future telemetry',()=>{process.env.OMNI_REMOTE_UNLOCK_ENABLED='true';expect(accessPolicy('unlock',asset,{...telemetry,observedAt:new Date(now-130000)},now)).toContain('stale');expect(accessPolicy('unlock',asset,{...telemetry,observedAt:new Date(now+100)},now)).toContain('stale')});
 it('admin unlock block prevents unlock while allowing restoration of the panel button',()=>{process.env.OMNI_REMOTE_UNLOCK_ENABLED='true';process.env.OMNI_PANEL_BUTTON_ENABLED='true';const blocked={...asset,unlockBlockedAt:new Date(now)};expect(accessPolicy('unlock',blocked,telemetry,now)).toContain('blocked');expect(accessPolicy('enable_panel_button',blocked,telemetry,now)).toBeNull()});
});
