# Ride dashboard implementation plan

Implemented: responsive fleet dashboard, operations navigation, fleet totals, searchable vehicle table, battery swap navigation, selected-bike Google Maps Embed, 15-second refresh and loading/error/empty states. Data comes from the authenticated /api/fleet/live endpoint.

Configure NEXT_PUBLIC_GOOGLE_MAPS_API_KEY with Maps Embed API enabled and browser referrer restrictions. Rebuild after configuration. Locations come from device reports; missing locations are never invented. GPS report age is shown independently of connection status.

Remaining delivery phases:
1. Full-fleet Google Maps JavaScript markers, clustering and viewport filtering.
2. Dedicated Ride module shells for swaps, maintenance and access; existing shared fleet module routes are currently retained.
3. Alerts, trip history, operator deployment/recovery and reports backed by role-protected APIs.
4. Observe-only geofences and OMNI validation of supported remote controls.
5. Staging browser verification and manufacturer physical-device testing.

Acceptance: selecting Locate displays the selected bike; stale location ages remain visible; battery swaps and maintenance stay accessible; authentication remains enforced.
