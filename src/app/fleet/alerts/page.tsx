import {ridePreviewEnabled} from '@/lib/ride-preview';
import FleetOverview from '../../ride-admin/FleetOverview';
import {fleetInitialFilter,FleetSearchParams} from '../../ride-admin/fleet-query';
type Props={searchParams:FleetSearchParams};
export default async function Page({searchParams}:Props){const initialFilter=await fleetInitialFilter(searchParams);return <FleetOverview initialPage={10} initialFilter={initialFilter} preview={await ridePreviewEnabled()}/>}
