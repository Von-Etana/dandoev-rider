import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {fleetRoles} from '@/lib/fleet-api';
import prisma from '@/lib/prisma';
export const GET=withRoles(fleetRoles,async()=>{
 const data=await prisma.user.findMany({where:{role:{in:['super_admin','operations_admin']}},select:{id:true,firstName:true,lastName:true},orderBy:{firstName:'asc'}});
 return NextResponse.json({data});
});
