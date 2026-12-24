import {ridePreviewEnabled} from '@/lib/ride-preview';
import FleetOverview from './FleetOverview';
import {fleetInitialFilter,FleetSearchParams} from './fleet-query';
type Props={searchParams:FleetSearchParams};
const views=['overview','live-tracking','vehicles','riders','trips','battery-swaps','stations','battery-inventory','maintenance','finance','alerts-tasks','reports-settings'];
export default async function RidePage({searchParams}:Props){const params=await searchParams;const view=typeof params.view==='string'?params.view:'overview';return <FleetOverview initialPage={Math.max(0,views.indexOf(view))} initialFilter={await fleetInitialFilter(Promise.resolve(params))} preview={await ridePreviewEnabled()}/>;}
