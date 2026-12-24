import type {Prisma} from '@prisma/client';
import {accessPolicy,accessOperations,type AccessOperation} from './bike-access-policy';
export async function dispatchEligibility(tx:Prisma.TransactionClient,command:{assetId:string;riderId:string;operation:string;expiresAt:Date;actor?:number}){
 const asset=await tx.vehicleAsset.findUnique({where:{id:command.assetId}});
 const telemetry=await tx.vehicleTelemetry.findFirst({where:{assetId:command.assetId},orderBy:{observedAt:'desc'}});
 const operator=await tx.user.findUnique({where:{id:command.riderId},select:{role:true,customerStatus:true}});
 const actor=command.actor??2;
 if(!asset||!operator)return {error:'Command owner is unavailable'};
 if(actor===2&&!['super_admin','operations_admin'].includes(operator.role))return {error:'Staff authorization is no longer valid'};
 if(actor===1&&operator.role!=='customer')return {error:'Rider account is no longer active'};
 if(actor===1&&operator.customerStatus==='suspended'&&command.operation==='unlock')return {error:'Rider access is suspended'};
 if(actor!==1&&actor!==2)return {error:'Unknown command actor'};
 if(actor===1&&!await tx.vehicleAssignment.findFirst({where:{assetId:command.assetId,riderId:command.riderId,endedAt:null},select:{id:true}}))return {error:'Rider is no longer assigned to this bike'};
 if(command.expiresAt.getTime()<=Date.now())return {error:'Command expired'};
 if(!accessOperations.includes(command.operation as AccessOperation))return {error:'Unsupported operation'};
 const error=accessPolicy(command.operation as AccessOperation,asset,telemetry);if(error)return {error};
 const unlockSession=command.operation==='lock'?await tx.vehicleCommand.findFirst({where:{assetId:command.assetId,operation:'unlock',status:'applied'},orderBy:{requestedAt:'desc'},select:{actor:true,sequence:true}}):null;
 if(command.operation==='lock'&&!unlockSession)return {error:'No confirmed unlock session'};
 return {asset,telemetry,unlockSession};
}
