import type {Metadata} from 'next';
import {requireRideOperator} from '@/lib/ride-admin-access';

export const metadata:Metadata={title:'DandoEV Ride Operations',description:'DandoEV Ride fleet operations workspace.'};
export default async function FleetLayout({children}:{children:React.ReactNode}){
 if(!(process.env.NODE_ENV==='development'&&process.env.RIDE_PREVIEW==='true'))await requireRideOperator('/ride-admin');
 return <div className="ride-workspace">{children}</div>;
}
