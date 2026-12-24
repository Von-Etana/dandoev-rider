import type {Prisma} from '@prisma/client';
export const accessOperations=['lock','unlock','enable_panel_button','disable_panel_button'] as const;
export type AccessOperation=typeof accessOperations[number];
export type AccessCapabilities={firmwareVersion?:string;lock?:boolean;unlock?:boolean;panelButton?:boolean;stationary?:boolean;verifiedBy?:string;verifiedAt?:string};
export function accessPolicy(operation:AccessOperation,asset:{imei:string|null;status:string;firmwareVersion:string|null;unlockBlockedAt:Date|null;accessCapabilities:Prisma.JsonValue},telemetry:{observedAt:Date;speedKmh:number|null;source:string|null}|null,now=Date.now()){
 const capabilities=(asset.accessCapabilities||{}) as AccessCapabilities;
 const flag=operation==='lock'?'OMNI_REMOTE_LOCK_ENABLED':operation==='unlock'?'OMNI_REMOTE_UNLOCK_ENABLED':'OMNI_PANEL_BUTTON_ENABLED';
 if(process.env[flag]!=='true')return 'Control is disabled for this deployment';
 if(!asset.imei||asset.status!=='active')return 'Bike is not active';
 if(!asset.firmwareVersion||capabilities.firmwareVersion!==asset.firmwareVersion||!capabilities.verifiedBy||!capabilities.verifiedAt)return 'Firmware capability is not verified';
 if(!(operation.includes('panel_button')?capabilities.panelButton:capabilities[operation as 'lock'|'unlock']))return 'Firmware does not support this control';
 if(operation==='unlock'&&asset.unlockBlockedAt)return 'Unlock is blocked by an administrator';
 if(!telemetry||now-telemetry.observedAt.getTime()>120000||telemetry.observedAt.getTime()>now)return 'Bike connection is stale';
 if(['lock','disable_panel_button'].includes(operation)&&(!capabilities.stationary||telemetry.source!=='s6'||telemetry.speedKmh!==0||now-telemetry.observedAt.getTime()>5000))return 'Fresh verified stationary telemetry is required';
 return null;
}
