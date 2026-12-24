# DandoEv Ride fleet management implementation

This document turns the requested rider, operator and PC management functions into the DandoEv Ride architecture.

## Product surfaces

### Rider app

The DandoEv Ride mobile app owns vehicle search, QR/Bluetooth access, trip state, wallet and payment history, ride records, alerts and support reports. It never parses OMNI frames; it consumes normalized APIs.

### Operator app

The operator surface owns vehicle search, deployment, recovery, maintenance tasks, inspections and device status checks. It is a separate role-based workspace from the customer finance dashboard.

### PC management backend

The Ride operations dashboard owns fleet map, users, vehicles, orders, alerts, permissions, maintenance, geofences and reports. The management route is `/ride-admin`; the existing Ebike commerce dashboard remains `/admin`.

## Core data model

Use the existing PostgreSQL/Prisma source of truth and extend it with these entities:

- `VehicleAsset`: IMEI, serial number, model, status, assignment, last telemetry, last position, capabilities and deployment state.
- `VehicleTelemetry`: battery, voltage, speed, lock state, signal, charging, odometer, observed/received timestamps and source quality.
- `VehiclePosition`: latitude, longitude, heading, accuracy, observed/received timestamps, source and estimated flag.
- `AccessCredential`: QR token hash, Bluetooth credential reference, rider, expiry, revoked state and last use.
- `RideSession`: rider, vehicle, started/ended timestamps, origin/destination, distance, duration, max speed, energy used and terminal status.
- `RentalOrder`: rider, vehicle, pricing, authorization, payment status, ride session and cancellation reason.
- `Geofence`: polygon, type, speed policy, operating hours, enabled state and enforcement mode.
- `FleetAlert`: category, severity, vehicle/rider, source event, status, assignee and audit trail.
- `MaintenanceTask`: vehicle, fault, priority, technician, checklist, parts, cost, status and resolution evidence.
- `DeviceCommand`: lock/unlock/find/configuration operation, actor, policy decision, sequence, expiry, dispatch and physical confirmation.

## API implementation

### Rider APIs

```text
GET  /api/ride/vehicles/nearby
POST /api/ride/access/qr/resolve
POST /api/ride/access/bluetooth/session
POST /api/ride/rides
GET  /api/ride/rides
GET  /api/ride/rides/:id
POST /api/ride/rides/:id/end
GET  /api/ride/vehicles/:id/status
POST /api/ride/vehicles/:id/commands
GET  /api/ride/orders
POST /api/ride/orders/:id/payment
POST /api/ride/fault-reports
```

### Operator APIs

```text
GET   /api/operator/vehicles
POST  /api/operator/vehicles/:id/deploy
POST  /api/operator/vehicles/:id/recover
GET   /api/operator/vehicles/:id/device-status
POST  /api/operator/vehicles/:id/inspection
GET   /api/operator/maintenance/tasks
POST  /api/operator/maintenance/tasks
PATCH /api/operator/maintenance/tasks/:id
```

### Management APIs

```text
GET   /api/management/fleet/map
GET   /api/management/users
GET   /api/management/vehicles
GET   /api/management/orders
GET   /api/management/alerts
POST  /api/management/geofences
PATCH /api/management/geofences/:id
GET   /api/management/reports/utilization
GET   /api/management/reports/revenue
GET   /api/management/audit-log
```

All command and management endpoints require role checks, request IDs, idempotency keys for mutations, and append-only audit records.

## OMNI gateway integration

The gateway receives device check-in and telemetry, normalizes Q0/H0/D0/S6, stores position/telemetry through the signed internal API, polls commands, and reports correlated results. OMNI acknowledgements are not treated as physical success until corroborating telemetry confirms the state.

Supported initial capabilities:

- Real-time position and status from Q0/H0/D0/S6.
- R0/L0/L1 lock and unlock flow where firmware is bench verified.
- Stationary-state lock protection.
- Device online/offline and stale-data detection.
- Gateway outbox and retry behavior.

Bluetooth access must remain a native mobile capability with short-lived credentials. QR access must resolve a signed, expiring station/vehicle token; QR data must never contain an unlock secret.

## Security and abnormal status

Create alerts for offline device, low battery, overspeed, geofence exit, unauthorized access, repeated command refusal, crash/fault report and suspected tampering. Alerts are visible in `/ride-admin`, assigned to operators and retained in the audit log.

Geofences should begin in observe-only mode. Enforced speed or return-to-zone behavior requires vendor-confirmed firmware support and physical-bike testing.

## Delivery order

1. Identity, roles, vehicle registration and telemetry normalization.
2. Ride dashboard fleet map, vehicle status and alerts.
3. Rider vehicle search, QR access and trip lifecycle.
4. Payment authorization and ride records.
5. Operator deployment, recovery and maintenance workflows.
6. Geofence observation and reporting.
7. OMNI bench validation for remote commands.
8. Utilization, revenue, maintenance and incident reports.

## Acceptance criteria

- A rider can find an available vehicle, resolve its QR code, start a trip, see trip status, pay and retrieve the ride record.
- An operator can deploy, recover and inspect a vehicle and complete a maintenance task.
- Management can see fleet location, status, users, orders, alerts, permissions and reports from `/ride-admin`.
- Device data includes observed time, received time, source and quality.
- Unknown/stale state is distinct from unlocked/online state.
- Every remote command has a policy decision, actor, correlation ID and terminal outcome.
- The system remains safe when the gateway, device, GPS, payment provider or app is offline.


## Dedicated modules and rider submissions

The operations workspace now routes each sidebar item to an independent view, with URL-backed fleet filters, selection and list pagination. Rider endpoints under `/api/rider` persist trip start/end sessions, service requests, faults and theft reports for the authenticated rider's currently assigned bike. Rider-entered trip sessions have no distance estimate and remain `rider_reported_pending_verification`; they do not contribute to OMNI-verified ride metrics. Rider theft reports open a critical alert and recovery task but do not claim that hardware was disabled.

Paystack wallet initialization marks an isolated top-up with `purpose=wallet_topup`; settlement remains server-side through the existing verified Paystack path. The separate Finance page retains finance role checks. Cabinet compartment mapping and battery health/cycles are surfaced as unavailable until the Yunku/device source is verified.

Before deployment, reconcile the Prisma migration history and apply the fleet workspace migration through the normal release process. Do not expose operational automations or bike controls until an OMNI bike and Yunku cabinet pass end-to-end validation.
