import {cookies} from 'next/headers';
import {verifySupabaseToken} from '@/lib/auth';

export async function ridePreviewEnabled(){
 if(process.env.NODE_ENV!=='development'||process.env.RIDE_PREVIEW!=='true')return false;
 const token=(await cookies()).get('token')?.value;
 if(!token)return true;
 const user=await verifySupabaseToken(token).catch(()=>null);
 return !user||!['super_admin','operations_admin','finance_admin'].includes(user.role);
}
