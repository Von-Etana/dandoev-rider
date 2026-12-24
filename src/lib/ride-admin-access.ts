import {cookies} from 'next/headers';
import {notFound,redirect} from 'next/navigation';
import {verifySupabaseToken} from '@/lib/auth';
import prisma from '@/lib/prisma';

const ALLOWED_ROLES = ['super_admin','operations_admin','finance_admin'];

export async function requireRideOperator(returnPath:string){
 const token=(await cookies()).get('token')?.value;
 if(!token)redirect(`/auth/signin?redirect=${encodeURIComponent(returnPath)}`);
 const user=await verifySupabaseToken(token).catch(()=>null);
 if(!user)redirect(`/auth/signin?redirect=${encodeURIComponent(returnPath)}`);
 let role=user.role;
 if(!ALLOWED_ROLES.includes(role)){
  const dbUser=await prisma.user.findUnique({where:{id:user.sub},select:{role:true}}).catch(()=>null);
  if(dbUser?.role)role=dbUser.role;
 }
 if(!ALLOWED_ROLES.includes(role))notFound();
}
