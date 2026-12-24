import {ridePreviewEnabled} from '@/lib/ride-preview';
import FleetOverview from '../../ride-admin/FleetOverview';
import {fleetInitialFilter,FleetSearchParams} from '../../ride-admin/fleet-query';
type Props={searchParams:FleetSearchParams};
export default async function Page({searchParams}:Props){return <FleetOverview initialPage={2} initialFilter={await fleetInitialFilter(searchParams)} preview={await ridePreviewEnabled()}/>;}
