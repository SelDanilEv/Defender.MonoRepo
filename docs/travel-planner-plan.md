# Travel Planner Extension Plan (TravelCalendarService)

Status: draft; contract frozen in `docs/travel-planner-contract.md` (the contract wins on any conflict). Date: 2026-11-01.

## Goal

Turn the travel calendar into a trip planner. A trip has stops on a map with dates and times, legs between stops with a transport mode, and places to visit. Any AI agent builds a full plan through MCP. Every read and write is available in the UI and in MCP.

Example: Home -(taxi)-> Warsaw Chopin airport -(flight)-> Kutaisi airport -(bus/transfer)-> Tbilisi.

## Current state

- Service: `src/Defender.TravelCalendarService` (net10.0, Mongo, layered, xUnit+Moq). Entities `TravelCalendar`, `TravelEvent` (OvernightTrip/DayTrip/...), `PointOfInterest` (text only, no coordinates).
- Portal BFF proxy: `src/Defender.Portal/src/WebUI/Controllers/V1/TravelCalendarController.cs` with user JWT pass-through.
- UI: `ClientApp/src/content/appPages/TravelCalendar/` (React 19, MUI 9). No map library.
- MCP: `src/Defender.Portal.Mcp` (Node, `@modelcontextprotocol/sdk` 1.31.0, OAuth via Portal). Has `defender_portal_calendar_get`.
- Postgres: AppHost `AddPostgres("postgres")` and `Defender.DistributedCache` `PostgresDistributedCache`. Used only as cache.

## Decisions

| Area | Choice | Reason |
|---|---|---|
| Map rendering | MapLibre GL JS + OpenFreeMap vector tiles (OSM data) | Open source, no API key, free public tiles |
| Road routing (walk, bike, car, taxi, bus) | FOSSGIS OSRM (`routed-{car,bike,foot}`), behind a provider interface | The OSRM demo server returns car results for every profile; FOSSGIS has real profiles. 1 req/s |
| Rail/metro/tram | Transitous (MOTIS) plan API, budget 600 requests/day, fallback Straight | Confirmed available in M0 research |
| Flight, ferry | Great-circle arc, computed client-side and server-side | No routing needed |
| Geocoding / place search | Photon (komoot) with Nominatim fallback | Free, OSM-based; respect usage policy |
| Primary store | Mongo, new collection `TravelItineraries` (1:1 with trip `TravelEvent`) | Keeps event document small, enables whole-plan replace from MCP |
| Cache | Postgres via existing `Defender.DistributedCache` for geocode and route responses | Reuse; public APIs need caching and rate limiting |
| MCP | Extend existing Node server `Defender.Portal.Mcp` with `travel_*` tools via Portal BFF | One MCP server, existing OAuth |

All external endpoints are called only from TravelCalendarService (server-side), never from the browser, except map tiles.

## Domain model (new)

`TravelItinerary` (collection `TravelItineraries`):
- `Id`, `EventId`, `OwnerUserId`, `Version`, `Timezone` (default), `CreatedAtUtc`, `UpdatedAtUtc`
- `Stops[]`: `Id`, `Order`, `Name`, `Kind` (Home, Airport, Station, Port, Hotel, City, Place, Other), `Location` (lat, lng), `Address`, `TimeZoneId` (IANA), `ArriveAt`, `DepartAt` (instant as DateTimeOffset, stored UTC; zone is display only), `Notes`, `HotelRef?`
- `Legs[]`: `Id`, `FromStopId`, `ToStopId`, `Mode`, `DepartAt`, `ArriveAt`, `Carrier`, `Number` (flight/train), `BookingRef`, `BookingUrl`, `CostAmount`, `Currency`, `DistanceMeters`, `DurationSeconds`, `Geometry` (simplified encoded polyline), `RouteSource` (FossgisOsrm, Transitous, GreatCircle, Straight, Manual), `Status` (Idea, Planned, Booked)
- `Places[]` (to visit): `Id`, `Name`, `Location`, `Category`, `NearStopId?`, `PlannedStart?`, `PlannedDurationMinutes?`, `IsMustVisit`, `IsVisited`, `Url`, `Notes`

Transport modes: Walk, Bicycle, Car, Taxi, Bus, Transfer, Train, Metro, Tram, Flight, Ferry, Rideshare, Other.

Derived (computed, not stored):
- Timeline segments: stay at stop = `DepartAt - ArriveAt`; travel = leg duration.
- Warnings: overlapping legs, leg arrives after next departure, gap without location, transfer buffer below threshold (flight 120 min, train 20 min, other 10 min, ferry 30 min), stop outside trip dates.
- Totals: cost per mode, total distance, time in transit vs at destinations. Feeds `TravelBudgetCalculator`.

Existing `PointOfInterest` stays for compatibility. Migration offered later to move it into `Places`.

## API (TravelCalendarService, `api/V1/travel-calendar/events/{eventId}/itinerary`)

- `GET` itinerary with derived timeline and warnings
- `PUT` replace whole itinerary (agent bulk write, requires `Version`)
- `POST|PUT|DELETE stops[/{id}]`, `POST stops/reorder` (delete of a stop used by legs returns 409 unless `?cascade=true`)
- `POST|PUT|DELETE legs[/{id}]`, `POST legs/{id}/route` (compute geometry)
- `POST|PUT|DELETE places[/{id}]`
- Every mutation carries `ExpectedVersion`, returns the full itinerary; 409 on mismatch
- `GET geo/search?q=&lat=&lon=` and `GET geo/reverse?lat=&lng=` (not event scoped)
- `POST geo/route` (mode, points) for previews
- `POST validate` (dry-run a full itinerary, return warnings, no write)
- `GET export.ics`, `GET export.gpx` (stretch)

Portal mirrors every route with `Auth(Roles.User)` and the same pass-through client.

## MCP tools (Defender.Portal.Mcp)

- Trip list/get/create reuse `defender_portal_calendar_get` and `defender_portal_calendar_mutate`
- All tools are named `defender_portal_travel_*`; new scopes `mcp:travel:write`, `mcp:travel:delete`; remove tools require `confirm: true`
- `travel_itinerary_get`, `travel_itinerary_replace`, `travel_itinerary_validate`
- `travel_stop_upsert`, `travel_stop_remove`, `travel_leg_upsert`, `travel_leg_remove`, `travel_place_upsert`, `travel_place_remove`
- `travel_geo_search`, `travel_route_preview`
- Resource or prompt: `travel_plan_guide` describing modes, buffers and the expected workflow (search places, create stops, add legs, validate, replace).

Tool inputs use zod schemas, times in ISO 8601 with offset, coordinates as `{lat,lng}`.

## Milestones

### M0 Spike and contracts (sequential, this session)
- Verify via Context7/docs: MapLibre + react-map-gl versions for React 19, OSRM public API limits, Photon/Nominatim policies, Transitous API availability.
- Freeze DTO and OpenAPI contract for itinerary, geo and MCP tool schemas in `docs/travel-planner-contract.md`.
- Done: contract doc committed; provider choices confirmed or replaced.

### M1 Domain and persistence (service)
- `TravelItinerary` entity, invariants, derived timeline and warnings in Domain.
- Mongo repository `TravelItineraries` with unique index on `EventId` and index on `OwnerUserId`; one shared itinerary per event. Read: owner and Accepted participants. Write: owner only in v1.
- Application service, validators, controller endpoints (no geo yet).
- Tests: Domain (timeline, warnings, timezones), Services, Validators, Controllers, Mongo BSON compatibility.
- Done: `dotnet test` green, endpoints run under Aspire.

### M2 Geo and Postgres cache (service, parallel after M0)
- `IGeocodingProvider` (Photon, Nominatim), `IRoutingProvider` (OSRM, GreatCircle), polyline simplification.
- Wire `Defender.DistributedCache` Postgres into TravelCalendarService; AppHost passes the Postgres reference.
- Rate limiter per provider, User-Agent per OSM policy, cache TTL (geocode 30 days, route 7 days).
- Tests with mocked `HttpMessageHandler` under `Tests/Infrastructure/Clients/`.
- Done: geo endpoints return cached results on second call (verified in Postgres table).

### M3 Portal BFF and MCP (parallel after M0)
- Portal: client, wrapper, DTOs, controller routes, tests.
- MCP: `travel_*` tools, guide prompt, tests in the MCP project.
- Done: an MCP client (MCP Inspector) builds the Warsaw -> Kutaisi -> Tbilisi example end to end locally.

### M4 UI map and itinerary editor (parallel after M0, uses mocked API until M1/M3 land)
- MapLibre map in trip drawer or a new `TravelPlanner` page: stops as numbered markers, legs as lines styled by mode (dashed for flight/ferry), places as pins.
- Search box (geocode), click map to add stop, drag to reorder, leg editor with mode picker and times.
- Done: Vitest component tests, UI works against local Aspire stack.

### M5 UI timeline ("where are we when")
- Day-by-day timeline: stays as blocks, legs as transport icons, gaps and warnings highlighted.
- Sync selection between timeline and map; "now" marker during the trip.
- Totals panel: time per city, transit time, cost per mode.
- Status: component tests and a `?plannerMock=1` browser screenshot verified. This does not prove the full Aspire and MCP trip flow.

### M6 Local end-to-end and docs
- Full local run with Aspire, an AI agent plans a trip through MCP, result visible on map and timeline.
- Update service README/AGENTS.md, root docs, Graphify refresh.
- Optional rename of the service (for example `TravelPlannerService`) as a separate change.
- Status (2026-11-01): INCOMPLETE. No full Aspire run has verified a trip created through MCP and then shown from persisted API data on both map and timeline. Source tests and the mock screenshot do not verify that flow. Graphify refresh is UNVERIFIED: incremental update failed because the manifest is missing, 138 semantic files need extraction without a configured provider key, and one source-corpus mismatch triggered fail-closed behavior. Transitous policy eligibility is UNVERIFIED; a configured contact alone does not prove eligibility. `TransitousEnabled` defaults to false. External geo requests need valid `UserAgentContact` and `UserAgentProduct` values.

## Parallel work split

After M0: M1 and M2 (same service, different folders: Domain/Application vs Infrastructure/Geo) can run in separate worktrees. M3 and M4 run in their own worktrees against the frozen contract. M5 starts after M4. Coordination via Parley topic `#travel-planner-...`.

## Extras worth adding

- Timezones per stop (critical for flights across zones).
- Transfer buffers and conflict warnings.
- Booking status per leg (Idea, Planned, Booked) and per hotel.
- Export to ICS (calendar) and GPX (navigation apps).
- Participants already exist on events; Accepted participants read the itinerary, writes are owner only in v1.
- Later: weather per stop and day, documents (tickets) per leg, offline map snapshot.

## Risks

- Public OSRM, Photon and Nominatim are fair-use services without SLA. Mitigation: Postgres cache, rate limiting, provider interface for swap.
- Rail routing quality without a paid provider. Mitigation: manual times plus straight line in v1.
- Mongo document size with long polylines. Mitigation: simplify geometry, cap points per leg.
