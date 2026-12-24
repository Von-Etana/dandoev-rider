import type {Prisma} from '@prisma/client';
export async function expireBikeCommands(tx:Prisma.TransactionClient,assetId?:string){
 const rows=assetId
  ?await tx.$queryRaw<{id:string;riderId:string;operation:string}[]>`UPDATE "vehicle_commands" SET "status"='unknown',"resultMessage"='Expired without device confirmation',"updatedAt"=NOW() WHERE "assetId"=${assetId} AND "expiresAt"<=NOW() AND "status" IN ('requested','queued','dispatched','acknowledged') RETURNING "id","riderId","operation"`
  :await tx.$queryRaw<{id:string;riderId:string;operation:string}[]>`UPDATE "vehicle_commands" SET "status"='unknown',"resultMessage"='Expired without device confirmation',"updatedAt"=NOW() WHERE "expiresAt"<=NOW() AND "status" IN ('requested','queued','dispatched','acknowledged') RETURNING "id","riderId","operation"`;
 for(const command of rows||[])await tx.auditLog.create({data:{userId:command.riderId,action:'bike_access_outcome',resource:'vehicle_command',details:JSON.stringify({commandId:command.id,operation:command.operation,status:'unknown',reason:'expired_without_confirmation'})}});
}
