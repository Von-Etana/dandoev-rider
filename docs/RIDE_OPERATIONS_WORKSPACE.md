# DandoEV Ride operations workspace

## What is connected

- `/fleet/live` shows the latest OMNI GPS and telemetry with stale and estimated positions identified. Google Maps clusters nearby bikes. Bike details include recent GPS, events, commands, trips and reported faults.
- `/fleet/alerts` stores deduplicated offline, low battery, locked movement, failed command, cabinet outage, empty cabinet and overdue maintenance alerts. Repeated reports preserve acknowledgement. Each alert creates one staff task.
- `/fleet/tasks` supports staff assignment and progress. The task and alert APIs audit staff changes. Automation does not dispatch a bike command.
- `/fleet/swap` shows cabinet availability, last sync, payment state and fulfilment outcome from existing swap tables. A paid swap is not assumed to be fulfilled.
- `/fleet/reports` counts completed gateway trips, distance, paid completed swaps, gross swap revenue, applied OMNI commands, mean battery samples and trip-hour utilization. Bike areas are assigned by staff. Swap revenue is unavailable under a bike area filter because swap purchases have no area reference.

## Production setup

1. Reconcile the existing Prisma migration history, including the two empty pending migration folders, before applying `20261215000000_fleet_operations_workspace`. Do not run `migrate deploy` on the hosted database while history remains unresolved.
2. Set `FLEET_SWEEP_SECRET` to a random value of at least 32 characters on the backend and as a GitHub Actions secret. The scheduled workflow calls the sweep every four minutes while active; GitHub schedule starts every ten minutes and can be delayed.
3. Configure `OMNI_INGEST_SECRET`, the OMNI gateway, a browser restricted Google Maps key, and the Yunku cabinet integration. Register actual devices. Keep the remote access feature flags disabled until physical validation.
4. Send signed gateway trip records to `POST /api/internal/omni/trip` with a stable external ID, start time and, on completion, end time and measured distance. Until this producer is connected, ride and utilization figures remain empty.
5. Verify one physical OMNI bike and one Yunku cabinet end to end before relying on automation. Check delayed telemetry, device disconnects, command outcomes, cabinet sync, swap payment versus release, and restoration after restart.

The internal sweep needs `Authorization: Bearer <FLEET_SWEEP_SECRET>`. It only raises or resolves alerts and creates tasks. It never locks, unlocks, disables a panel button, powers off or restarts a vehicle.

All report days use UTC. Availability is marked unavailable until a verified uptime series exists. No figures are generated from the illustrative preview fleet.
