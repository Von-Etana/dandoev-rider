import type { Metadata } from 'next';
import {requireRideOperator} from '@/lib/ride-admin-access';

export const metadata: Metadata = {
  title: 'DandoEv Ride Operations',
  description: 'Operations dashboard for the DandoEv Ride app.',
};

export default async function RideAdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if(!(process.env.NODE_ENV==='development'&&process.env.RIDE_PREVIEW==='true'))await requireRideOperator('/ride-admin');
  return <div className="ride-workspace">{children}</div>;
}
