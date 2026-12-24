# Ride live fleet setup

1. The configured hosted database already has vehicle asset, position and telemetry tables. Historical migration files have been recovered from Git and match the hosted checksums. Two empty duplicate migration directories remain locally, and the speed telemetry migration remains unapplied. Resolve those before running `prisma migrate deploy`.
2. Set the same 32-character or longer `OMNI_INGEST_SECRET` on this backend and the DandoEV gateway. Set `EBIKE_API_URL` on the gateway to the backend URL. Never use the finance fleet map as Ride GPS data.
3. Sign in as a super admin or operations admin and register each test bike's 15-digit IMEI, serial and bike model on the Vehicles & riders page. The gateway requires an IMEI in its allowlist and the backend requires a registered bike.
4. Configure `RIDE_GOOGLE_MAPS_API_KEY` on the backend, or use the existing browser key in Admin integrations. The Ride key takes precedence. Restrict it to the dashboard origin and enable Maps JavaScript API.
5. Start the gateway with its OMNI IMEI allowlist and a reachable bike. Position and heartbeat events flow to `/api/internal/omni/position` and `/api/internal/omni/telemetry`. The dashboard polls `/api/fleet/live` every 15 seconds. Verify the observed age, battery, speed and lock state on a physical test bike.

The current hosted telemetry table does not yet have the speed columns from the local pending migration, so speed is unverified in the dashboard. The signed command endpoint answers gateway polling, but returns no commands while `OMNI_REMOTE_UNLOCK_ENABLED` is off. It rechecks connection freshness, active rider assignment and the admin access block before claiming an unlock. Remote lock remains unavailable without verified stationary telemetry. RFID and physical command results still need firmware and hardware validation. No live bike validation has been performed here.

The Battery swaps and Maintenance pages read current cabinet availability and maintenance cases from the hosted database. They are read-only operations views.
