import {ridePreviewEnabled} from '@/lib/ride-preview';
import FleetOverview from '../../ride-admin/FleetOverview';
export default async function Page(){return <FleetOverview initialPage={10} initialOpsView="tasks" preview={await ridePreviewEnabled()}/> }
