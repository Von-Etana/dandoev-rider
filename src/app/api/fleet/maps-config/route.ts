import {NextResponse} from 'next/server';
import {withRoles} from '@/lib/api-handler';
import {googleMapsKey} from '@/lib/integration-settings';

export const GET=withRoles(['super_admin','operations_admin'],async()=>{
 const apiKey=process.env.RIDE_GOOGLE_MAPS_API_KEY||process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY||await googleMapsKey('browser');
 return NextResponse.json({success:true,data:{apiKey:apiKey??null}});
});
