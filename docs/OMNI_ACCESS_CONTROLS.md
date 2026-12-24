# OMNI access controls

The Ride bike details panel has separate lock and instrument panel button controls. A reason is required for each request. Device-confirmed button state and confirmation time remain separate from pending commands. The administrative unlock block remains independent.

## Deployment

Run `node --env-file=.env scripts/check-omni-access.cjs` from the backend directory to check migration folders, required database columns, pending-command conflicts, the uniqueness index, registered bikes and signing-secret presence. The check is read-only and prints no credentials. A failing check exits with code 1.

Keep `OMNI_REMOTE_UNLOCK_ENABLED`, `OMNI_REMOTE_LOCK_ENABLED` and `OMNI_PANEL_BUTTON_ENABLED` false until the exact bike firmware has passed bench testing. Reconcile the recovered migration history and remove the two empty duplicate migration directories before deploying migrations. The existing speed telemetry migration must precede `20261214000000_panel_button_control`. That migration adds verified capabilities, confirmed panel state and a unique constraint on pending commands. Resolve any existing pending duplicates before applying the index. No database migrations were applied during this implementation.

After bench tests, a super admin records firmware capabilities through `POST /api/fleet/assets/{id}/capabilities`. Send `firmwareVersion`, boolean `lock`, `unlock`, `panelButton`, `stationary` flags and an `evidence` description. Verification records the staff member and time. Include optional `status: "active"` to activate the verified test bike, or `status: "inventory"` to remove it from remote operation. Changing the device firmware invalidates capability matching until it is verified again. Set `OMNI_VERIFIED_S6_IMEIS` on the gateway only for devices verified to use the implemented S6 speed scale of 1 km/h per unit.

## Command behavior

Staff submit `POST /api/fleet/assets/{id}/commands` with an operation and reason. Operations are `lock`, `unlock`, `enable_panel_button` and `disable_panel_button`. The same route's GET returns availability reasons, device states and recent requests. The gateway claims requests and reauthorizes immediately before dispatch. Only super admins and operations admins may submit these controls. Authorization, firmware, connection, expiry and stationary checks are repeated before dispatch.

Lock and panel disable require S6 speed zero reported within five seconds, a verified stationary capability, and a matching recent S6 report on the live gateway session. Lock also requires a previously applied unlock session for L1 correlation. Unlock requires the administrative unlock block to be clear. Button controls do not change that block or Bluetooth/RFID permissions.

R0/L0/L1 lock transitions require a correlated device result and a subsequent matching H0. V4 uses request 1 for enable and 2 for disable, and response 0 for enabled and 1 for disabled. V4 allows one request per TCP session because its replies lack a sequence number. Reconnect the device before another V4 request, even after success. A timeout, lost connection or late device result is unknown and cannot confirm a later request. The gateway never retries V4 automatically.

Requested operations and outcome transitions are audited. Unknown is not success. Power off and restart are not provided by these controls. Physical firmware behavior, button restoration and power-cycle persistence still require OMNI testing.
