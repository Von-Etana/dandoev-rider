import {cookies} from 'next/headers';
import {notFound,redirect} from 'next/navigation';
import {verifySupabaseToken} from '@/lib/auth';

export async function requireRideOperator(returnPath:string){
 const token=(await cookies()).get('token')?.value;
 if(!token)redirect(`/auth/signin?redirect=${encodeURIComponent(returnPath)}`);
 const user=await verifySupabaseToken(token).catch(()=>null);
 if(!user)redirect(`/auth/signin?redirect=${encodeURIComponent(returnPath)}`);
 if(!['super_admin','operations_admin','finance_admin'].includes(user.role))notFound();
}
