# Defender Travel Calendar Service

Owns each authenticated user's travel calendar shell, scheduled and queued trips, shared-event participants, POIs, budgets, theme, and packing checklist. Personal settings are stored in MongoDB collection `TravelCalendars`, while canonical shared events are stored in `TravelEvents`.

## Local development

```powershell
dotnet restore Defender.TravelCalendarService.sln
dotnet test Defender.TravelCalendarService.sln
dotnet run --project src/WebApi/WebApi.csproj --launch-profile Local
```

The API is served on `http://localhost:47064`; health is `GET /health`; authenticated operations are rooted at `/api/V1/travel-calendar`.

Local and Debug profiles use a documented development-only JWT key when the local secret store has not been seeded. Dev and Prod always require `JwtSecret` from the normal secret provider.

## Travel itinerary domain

`TravelItinerary` (one per event, embedded stops, legs and places, optimistic `Version`) lives in `src/Domain/Entities`. Invariants and limits follow `docs/travel-planner-contract.md` sections 3 and 7; violations throw `TravelCalendarValidationException` with `TRAVEL_ITINERARY_*` codes (`TravelItineraryErrorCodes`). Timeline, warnings and totals are pure functions in `src/Domain/Services` (`ItineraryAnalyzer.Analyze(itinerary, tripStart, tripEnd)`). Time zone ids are resolved with `TimeZoneInfo`, so the host needs ICU or tzdata.

### Itinerary API

Base `api/V1/travel-calendar/events/{eventId}/itinerary`, all routes `[Auth(Roles.User)]`:

| Verb | Path | Success |
|---|---|---|
| GET | `` | 200, empty Version 0 itinerary when none exists |
| PUT | `` | 200, full replace |
| POST | `validate` | 200, warnings, timeline, totals, no write |
| POST / PUT / DELETE | `stops`, `stops/{stopId}` (`?cascade=false`), `stops/reorder` | 201 / 200 |
| POST / PUT / DELETE | `legs`, `legs/{legId}` | 201 / 200 |
| POST | `legs/{legId}/route` | 200 |
| POST / PUT / DELETE | `places`, `places/{placeId}` | 201 / 200 |

- Every mutation carries `expectedVersion` and returns the full itinerary with `version = old + 1`. Mismatch: 409 `TRAVEL_ITINERARY_VERSION_CONFLICT` with `currentVersion`. Deleting a stop that has legs: 409 `TRAVEL_ITINERARY_STOP_HAS_LEGS` unless `cascade=true`.
- Read: event owner and Accepted participants. Write: owner only. Everyone else gets 404.
- Mongo collection `TravelItineraries`, one document per `EventId`. Indexes `ux_event_id` (unique) and `ix_owner_user_id`. Times are stored as `{ utc, offsetMinutes }` so the original offset survives.
- `legs/{legId}/route` and auto-routing on full replace use `IGeoRouteService` (see Geo below). A provider failure on `legs/{legId}/route` returns 502 `TRAVEL_GEO_UPSTREAM_FAILED`; auto-routing on replace falls back to `Straight` without an error.

## Geo (search, reverse, route preview)

Routes under `/api/V1/travel-calendar/geo` (any authenticated user): `GET search`, `GET reverse`, `POST route`. Contract: `docs/travel-planner-contract.md` sections 5, 9, 10.

- Providers: Photon (search, reverse) with Nominatim fallback for non-autocomplete requests, FOSSGIS OSRM for road modes, Transitous for Train/Metro/Tram (rolling quota, Straight fallback with a `Notice`), local great-circle for Flight/Ferry. Geometry is polyline6, simplified to at most 2000 points.
- Rate limit: 1 request per second per provider for FOSSGIS, Nominatim and Transitous.
- Cache: Postgres via `AddPostgresDistributedCache`, connection from secret `DistributedCacheConnectionString`, section `DistributedCacheOptions`. Key and TTL table is in contract section 10. Aspire injects the connection (`UsesPostgres: true`). Search and route cache failures fall through to providers; Transitous additionally needs the Postgres quota store and fails closed to the Straight route when it is unavailable.
- Transitous quota: each upstream itinerary request reserves one slot in a shared rolling 24-hour window before the call. `TransitousDailyBudget` defaults to 600 and is capped at 720 per rolling 24 hours. Reservations are never refunded after an upstream attempt. The quota uses separate Postgres tables and leaves distributed-cache behavior unchanged.
- The checked-in WebApi `GeoOptions` sets `UserAgentContact` to the repository URL `https://git.home.coded-by-danil.dev/danil/Defender.MonoRepo` and `UserAgentProduct` to `Defender.TravelCalendarService/1.0`. The contact must be a valid email or HTTPS URL on a non-example domain; external geo calls fail with an actionable configuration error otherwise. `TransitousEnabled` is false by default and true only in Local and Debug; Transitous use in Dev and Prod needs an explicit decision. `TransitousDailyBudget` defaults to 600; provider base URLs and `RequestTimeoutSeconds` are also configurable.
- Transitous eligibility under provider policy is unverified. A configured contact value alone does not establish eligibility.
- Attribution the UI must show: OpenFreeMap, © OpenMapTiles, Data from OpenStreetMap, Routing by FOSSGIS (https://routing.openstreetmap.de/), Transit data: Transitous sources (https://transitous.org/sources/).
