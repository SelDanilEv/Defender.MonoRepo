# Travel Planner Contract (M0, frozen)

Status: frozen for M1-M4. Date: 2026-11-01. Companion of `docs/travel-planner-plan.md`. Changes after freeze need a contract PR that updates this file first.

Addendum 2026-11-01, approved geo safety update: `GET geo/search` accepts optional `autocomplete` (default `false`). The planner sends `true` for debounced lookup. Autocomplete uses Photon only and has a separate cache partition.

Addendum 2026-11-01, Transitous quota erratum: section 9 and 10 below describe the shared rolling 24-hour PostgreSQL reservation quota. This replaces the original daily cache-counter note; the itinerary and geo API wire contract is unchanged. Transitous policy eligibility remains unverified. A configured contact alone does not establish eligibility.

## 1. Wire format rules

| Rule | Value |
|---|---|
| Casing | camelCase property names (C# PascalCase below is the DTO shape) |
| Enums | strings, exact names listed in section 3 |
| Time | ISO 8601 with offset (`DateTimeOffset`), e.g. `2026-12-10T07:55:00+01:00`. Input without offset is rejected (400). Canonical value is the instant, stored UTC in Mongo. |
| Time zone | each stop has IANA `TimeZoneId` (e.g. `Europe/Warsaw`). Used only for display and for deriving local dates. Leg `DepartAt` is shown in the from-stop zone, `ArriveAt` in the to-stop zone. No wall-time storage, so DST gaps and repeats are a display concern only. |
| Dates | `yyyy-MM-dd` where a date (not instant) is needed |
| Money | `CostAmount` decimal (nullable) plus `CurrencyCode` ISO 4217 (3 letters, upper case). Never a float. |
| Coordinates | `GeoPointDto { Lat, Lng }`, degrees WGS84. Lat -90..90, Lng -180..180. |
| Geometry | polyline6 string (Google polyline algorithm, precision 1e-6, order lat,lng). Max 2000 points per leg after simplification. Absent for Manual legs without a route. |
| Ids | `Guid`. Client may supply ids in replace/upsert; server generates when absent. |
| URLs | `BookingUrl` and `Url` accept only `http` or `https`; validator rejects other schemes. |
| Errors | RFC 7807 ProblemDetails, same mapping as `src/Defender.TravelCalendarService/src/WebApi/ConfigureServices.cs:55` (conflict 409, validation 422). Error `code` field holds a stable code string. |

## 2. Concurrency

- One shared itinerary per `TravelEvent`. The itinerary document has `Version` (long, starts at 0 for a not-yet-created itinerary, first write makes it 1).
- Every mutation (PUT replace, and each stop/leg/place create, update, delete, reorder, and `legs/{legId}/route`) carries `ExpectedVersion` of the itinerary document (naming matches `TravelCalendarRequests.cs:5`).
- Success returns the full updated `TravelItineraryDto` with `Version = old + 1` (201 for creates, 200 otherwise).
- Mismatch returns 409 ProblemDetails with code `TRAVEL_ITINERARY_VERSION_CONFLICT` and extension `currentVersion`. Mongo replace filters by `Id` + `Version` (pattern `TravelEventRepository.cs:76-83`).
- Delete bodies carry `{ "expectedVersion": n }` like existing `VersionedRequest` deletes.

## 3. Enums

| Enum | Values |
|---|---|
| StopKind | Home, Airport, Station, Port, Hotel, City, Place, Other |
| TransportMode | Walk, Bicycle, Car, Taxi, Bus, Transfer, Train, Metro, Tram, Flight, Ferry, Rideshare, Other |
| LegStatus | Idea, Planned, Booked |
| RouteSource | FossgisOsrm, Transitous, GreatCircle, Straight, Manual |
| TimelineSegmentKind | Stay, Travel, Gap |
| WarningSeverity | Info, Warning, Error |
| WarningCode | LegOverlap, ArrivalAfterNextDeparture, MissingLeg, TransferBufferTooShort, StopOutsideTripDates, MissingTimeZone, NegativeDuration, OffsetZoneMismatch |

## 4. DTOs (C# records)

```csharp
public record GeoPointDto(double Lat, double Lng);

public record TravelItineraryDto(
    Guid Id,
    Guid EventId,
    Guid OwnerUserId,
    long Version,
    string? DefaultTimeZoneId,
    IReadOnlyList<ItineraryStopDto> Stops,
    IReadOnlyList<ItineraryLegDto> Legs,
    IReadOnlyList<ItineraryPlaceDto> Places,
    IReadOnlyList<TimelineSegmentDto> Timeline,
    IReadOnlyList<ItineraryWarningDto> Warnings,
    ItineraryTotalsDto Totals,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc);

public record ItineraryStopDto(
    Guid Id,
    int Order,
    string Name,
    StopKind Kind,
    GeoPointDto Location,
    string? Address,
    string? TimeZoneId,
    DateTimeOffset? ArriveAt,
    DateTimeOffset? DepartAt,
    string? Notes,
    string? HotelRef);

public record ItineraryLegDto(
    Guid Id,
    Guid FromStopId,
    Guid ToStopId,
    TransportMode Mode,
    DateTimeOffset? DepartAt,
    DateTimeOffset? ArriveAt,
    string? Carrier,
    string? Number,
    string? BookingRef,
    string? BookingUrl,
    decimal? CostAmount,
    string? CurrencyCode,
    int? DistanceMeters,
    int? DurationSeconds,
    string? Geometry,
    RouteSource RouteSource,
    LegStatus Status,
    string? Notes);

public record ItineraryPlaceDto(
    Guid Id,
    string Name,
    GeoPointDto Location,
    string? Category,
    Guid? NearStopId,
    DateTimeOffset? PlannedStart,
    int? PlannedDurationMinutes,
    bool IsMustVisit,
    bool IsVisited,
    string? Url,
    string? Notes);

public record TimelineSegmentDto(
    TimelineSegmentKind Kind,
    DateTimeOffset Start,
    DateTimeOffset End,
    Guid? StopId,
    Guid? LegId,
    string? TimeZoneId);

public record ItineraryWarningDto(
    WarningCode Code,
    WarningSeverity Severity,
    string MessageKey,
    IReadOnlyList<Guid> StopIds,
    IReadOnlyList<Guid> LegIds);

public record ItineraryTotalsDto(
    int TotalDistanceMeters,
    int TransitSeconds,
    int StaySeconds,
    int GapSeconds,
    IReadOnlyList<ModeTotalDto> ByMode,
    IReadOnlyList<CurrencyTotalDto> CostByCurrency);

public record ModeTotalDto(TransportMode Mode, int DistanceMeters, int DurationSeconds, int LegCount);
public record CurrencyTotalDto(string CurrencyCode, decimal Amount);
```

Request records. `ExpectedVersion` is mandatory on every mutation.

```csharp
public record ReplaceItineraryRequest(
    long ExpectedVersion,
    string? DefaultTimeZoneId,
    IReadOnlyList<ItineraryStopInput> Stops,
    IReadOnlyList<ItineraryLegInput> Legs,
    IReadOnlyList<ItineraryPlaceInput> Places);

public record ValidateItineraryRequest(   // POST validate, no write, no version check
    IReadOnlyList<ItineraryStopInput> Stops,
    IReadOnlyList<ItineraryLegInput> Legs,
    IReadOnlyList<ItineraryPlaceInput> Places);

// Input shapes equal the DTO shapes minus derived fields; Id optional (server generates).
public record ItineraryStopInput(Guid? Id, int? Order, string Name, StopKind Kind, GeoPointDto Location,
    string? Address, string? TimeZoneId, DateTimeOffset? ArriveAt, DateTimeOffset? DepartAt, string? Notes, string? HotelRef);
public record ItineraryLegInput(Guid? Id, Guid FromStopId, Guid ToStopId, TransportMode Mode,
    DateTimeOffset? DepartAt, DateTimeOffset? ArriveAt, string? Carrier, string? Number, string? BookingRef,
    string? BookingUrl, decimal? CostAmount, string? CurrencyCode, int? DistanceMeters, int? DurationSeconds,
    string? Geometry, RouteSource? RouteSource, LegStatus Status, string? Notes);
public record ItineraryPlaceInput(Guid? Id, string Name, GeoPointDto Location, string? Category, Guid? NearStopId,
    DateTimeOffset? PlannedStart, int? PlannedDurationMinutes, bool IsMustVisit, bool IsVisited, string? Url, string? Notes);

public record UpsertStopRequest(long ExpectedVersion, ItineraryStopInput Stop);
public record UpsertLegRequest(long ExpectedVersion, ItineraryLegInput Leg);
public record UpsertPlaceRequest(long ExpectedVersion, ItineraryPlaceInput Place);
public record ReorderStopsRequest(long ExpectedVersion, IReadOnlyList<Guid> StopIds);   // full ordered list
public record ComputeLegRouteRequest(long ExpectedVersion);                              // server picks provider by Mode
public record DeleteItineraryItemRequest(long ExpectedVersion);                          // DELETE body
```

Replace semantics: lists are the full truth. `Order` defaults to list index. Legs reference stops by `Id`, so a replace must carry explicit stop ids; mapping legs by stop `Order` is not supported. Legs without `Geometry` and with `RouteSource` null are routed server-side best effort (failure leaves `Straight`, adds no error).

Geo records:

```csharp
public record GeoSearchResultDto(
    string Name,
    string? Label,            // full display line
    GeoPointDto Location,
    string? Country,
    string? City,
    string? Street,
    string? HouseNumber,
    string? Kind,             // OSM key:value, e.g. "aeroway:aerodrome"
    StopKind SuggestedKind,
    string? TimeZoneId,       // null when unknown
    string Source);           // "photon" | "nominatim"

public record RoutePreviewRequest(
    TransportMode Mode,
    IReadOnlyList<GeoPointDto> Points,   // 2..25
    DateTimeOffset? DepartAt);

public record RoutePreviewResponse(
    RouteSource RouteSource,
    int DistanceMeters,
    int DurationSeconds,
    string Geometry,                     // polyline6, simplified, max 2000 points
    bool IsApproximation,                // true for Straight and GreatCircle
    string? Notice);                     // e.g. "TransitousBudgetExhausted"
```

## 5. REST routes

TravelCalendarService base: `api/V1/travel-calendar/events/{eventId}/itinerary`. All routes `[Auth(Roles.User)]`, `eventId` is `Guid`.

| Verb | Path (relative to base) | Request | Response | Status |
|---|---|---|---|---|
| GET | `` | none | TravelItineraryDto (empty, Version 0, when none exists yet) | 200, 404 event missing or no access |
| PUT | `` | ReplaceItineraryRequest | TravelItineraryDto | 200, 400, 404, 409, 422 |
| POST | `validate` | ValidateItineraryRequest | `{ warnings: ItineraryWarningDto[], timeline: TimelineSegmentDto[], totals: ItineraryTotalsDto }` | 200, 400, 404, 422 (structural errors only) |
| POST | `stops` | UpsertStopRequest (Stop.Id null) | TravelItineraryDto | 201, 400, 404, 409, 422 |
| PUT | `stops/{stopId}` | UpsertStopRequest | TravelItineraryDto | 200, 400, 404, 409, 422 |
| DELETE | `stops/{stopId}?cascade=false` | DeleteItineraryItemRequest | TravelItineraryDto | 200, 404, 409 (version, or `StopHasLegs` unless `cascade=true`) |
| POST | `stops/reorder` | ReorderStopsRequest | TravelItineraryDto | 200, 400, 404, 409, 422 |
| POST | `legs` | UpsertLegRequest | TravelItineraryDto | 201, 400, 404, 409, 422 |
| PUT | `legs/{legId}` | UpsertLegRequest | TravelItineraryDto | 200, 400, 404, 409, 422 |
| DELETE | `legs/{legId}` | DeleteItineraryItemRequest | TravelItineraryDto | 200, 404, 409 |
| POST | `legs/{legId}/route` | ComputeLegRouteRequest | TravelItineraryDto (leg geometry, distance, duration, RouteSource set) | 200, 404, 409, 422, 502 |
| POST | `places` | UpsertPlaceRequest | TravelItineraryDto | 201, 400, 404, 409, 422 |
| PUT | `places/{placeId}` | UpsertPlaceRequest | TravelItineraryDto | 200, 400, 404, 409, 422 |
| DELETE | `places/{placeId}` | DeleteItineraryItemRequest | TravelItineraryDto | 200, 404, 409 |

Geo routes (not event scoped), base `api/V1/travel-calendar/geo`:

| Verb | Path | Request | Response | Status |
|---|---|---|---|---|
| GET | `search` | query `q` (2..200), `lat?`, `lon?`, `limit?` (1..10, default 5), `lang?` (default `en`), `autocomplete?` (boolean, default `false`) | GeoSearchResultDto[] | 200, 400, 422, 502, 503 |
| GET | `reverse` | query `lat`, `lng` | GeoSearchResultDto (or 404 when nothing found) | 200, 400, 404, 422, 502, 503 |
| POST | `route` | RoutePreviewRequest | RoutePreviewResponse | 200, 400, 422, 502, 503 |

Status code meaning: 200 ok, 201 created, 204 reserved (not used by itinerary routes because mutations return the full itinerary), 400 malformed body or missing offset, 404 not found or no access (no distinction, avoids leaking existence), 409 version conflict or `StopHasLegs`, 422 validation (limits, bad enum, bad URL scheme, unknown stop id, `FromStopId == ToStopId`), 502 upstream geo provider failure (after provider fallback), 503 invalid geo provider identity configuration (no external request sent).

Delete rules: deleting a stop referenced by any leg returns 409 code `TRAVEL_ITINERARY_STOP_HAS_LEGS` (alias `StopHasLegs`) unless `?cascade=true`, which also removes those legs. Places referencing the removed stop get `NearStopId = null`. Deletes are versioned.

Portal BFF mirrors every route above under the existing Portal convention `api/travelcalendar/...` (from `ApiControllerBase` `[Route("api/[controller]")]`, also used by MCP at `portal-tools.ts:34`), keeping the service subpaths: `api/travelcalendar/events/{eventId}/itinerary/...` and `api/travelcalendar/geo/...`. Implement as a separate Portal controller `TravelItineraryController` with explicit `[Route("api/travelcalendar")]`, `[Auth(Roles.User)]`, and the user JWT pass-through client.

## 6. Authorization

| Operation | Allowed |
|---|---|
| Read itinerary (GET, validate) | event owner and participants with `Status == Accepted`. Pending and declined invitees still see the event (current behavior) but get 404 for the itinerary. |
| Write itinerary (every mutation) | event owner only in v1. Matches the current TravelEvent edit rule (`TravelEventRepository.cs:22-29`, `TravelEvent.cs:69-76,275-280`). |
| Geo routes | any authenticated user |

Open question OQ1: allow Accepted participants to write. Deferred; would need a conflict-friendly per-item merge or the single Version will cause frequent 409s.

## 7. Limits and validation

| Limit | Value |
|---|---|
| Stops per itinerary | 200 |
| Legs per itinerary | 200 |
| Places per itinerary | 500 |
| Geometry points per leg | 2000 after simplification |
| Name | 1..200 chars; Notes 4000; Carrier, Number, BookingRef 100; Address 300; Url fields 2000 |
| Currency | ISO 4217, 3 upper-case letters; required when `CostAmount` set; amount >= 0 |
| TimeZoneId | must exist in IANA tz database; invalid is 422, missing is warning `MissingTimeZone` |
| Legs | `FromStopId` and `ToStopId` exist, differ; `ArriveAt >= DepartAt` is a warning (`NegativeDuration`), not rejection, so agents can save drafts |
| Places | `NearStopId` must exist or be null |

## 8. Timeline and warnings

Timeline derivation (computed on every read and validate, never stored):

| Segment | Rule |
|---|---|
| Stay | stop `ArriveAt..DepartAt` (needs both) |
| Travel | leg `DepartAt..ArriveAt` (needs both) |
| Gap | any uncovered interval between consecutive segments ordered by start |

Warnings (stops ordered by `Order`; "consecutive" means adjacent in that order):

| Code | Severity | Rule |
|---|---|---|
| LegOverlap | Error | two legs' `[DepartAt, ArriveAt]` intervals intersect |
| ArrivalAfterNextDeparture | Error | leg `ArriveAt` is later than `DepartAt` of the next leg leaving the same stop |
| MissingLeg | Warning | no leg from stop N to stop N+1 |
| TransferBufferTooShort | Warning | time between arriving leg `ArriveAt` and next leg `DepartAt` at the stop is below the threshold chosen by the next leg's mode: Flight 120 min, Train 20 min, Ferry 30 min, any other mode 10 min |
| StopOutsideTripDates | Warning | stop local date (in stop zone) outside event `StartDate..EndDate` |
| MissingTimeZone | Warning | stop has no `TimeZoneId` |
| NegativeDuration | Error | leg `ArriveAt < DepartAt` or stop `DepartAt < ArriveAt` |
| OffsetZoneMismatch | Warning | the offset on a time does not match the stop's zone offset at that instant |

`MessageKey` format: `travel.warning.<camelCaseCode>` (UI localizes). Plan file draft threshold "default 15 min" is replaced by 10 min.

Totals: `TotalDistanceMeters` sums leg distance; `TransitSeconds` sums Travel segments; `StaySeconds` sums Stay; `GapSeconds` sums Gap; `ByMode` per mode; `CostByCurrency` sums `CostAmount` per currency (no conversion).

## 9. Geo providers (server side only, called from TravelCalendarService)

| Need | Provider | Details |
|---|---|---|
| Road routing | FOSSGIS OSRM `https://routing.openstreetmap.de/routed-{car\|bike\|foot}/route/v1/driving/{lon,lat;lon,lat}?overview=full&geometries=polyline6` | Car, Taxi, Bus, Transfer, Rideshare -> `routed-car`; Bicycle -> `routed-bike`; Walk -> `routed-foot`. Max 1 req/s (rate limiter), identifying User-Agent with contact. RouteSource `FossgisOsrm`. The profile segment decides the profile; the path word `driving` stays fixed (the OSRM demo server returns car results for every profile, so it is not used). |
| Rail, metro, tram | Transitous (MOTIS) `https://api.transitous.org/api/v5/plan?fromPlace=lat,lng&toPlace=lat,lng&time=ISO` | Train, Metro, Tram. The shared rolling quota defaults to 600 and is capped at 720 reservations per 24 hours. Reserve before each upstream request; do not refund after an attempt. Exhaustion falls back to `Straight` with `Notice = "TransitousBudgetExhausted"`. Quota database or provider failure falls back with `Notice = "TransitousUnavailable"`. RouteSource `Transitous`. Policy eligibility is unverified. |
| Flight, Ferry | GreatCircle, computed locally | No HTTP call. Arc sampled by great-circle interpolation, encoded polyline6. RouteSource `GreatCircle`. |
| Other | `Straight` | Straight line, `IsApproximation = true`. |
| Geocoding | Photon `https://photon.komoot.io/api/?q=&lat=&lon=&limit=&lang=` and `https://photon.komoot.io/reverse?lat=&lon=` | Primary, supports autocomplete. |
| Geocoding fallback | Nominatim | Only for non-autocomplete requests (1 req/s, UA, cached, no bulk). |

Attribution strings required in UI (map footer or info popover):

- OpenFreeMap
- © OpenMapTiles
- Data from OpenStreetMap
- Routing by FOSSGIS (link to `https://routing.openstreetmap.de/`)
- Transit data: Transitous sources (link `https://transitous.org/sources/`)

Map tiles come from OpenFreeMap (`https://tiles.openfreemap.org/styles/liberty`); the browser calls only tiles, everything else goes through the service.

## 10. Cache

- Reuse `Defender.DistributedCache` Postgres implementation: `AddPostgresDistributedCache` (`src/Defender.DistributedCache/src/Defender.DistributedCache/Postgres/Extensions/DistributedCache.cs:12`), bind section `DistributedCacheOptions`, connection from secret `DistributedCacheConnectionString` (same pattern as Portal `ConfigureServices.cs:43`).
- AppHost: set `UsesPostgres: true` for `travel-calendar` in `src/Defender.AppHost/AppHostConfiguration.cs` (the `new("travel-calendar", ...)` entry, ~line 144), which injects `Defender_App_DistributedCacheConnectionString`.

| Key | TTL |
|---|---|
| `geo:search:{lang}:{autocomplete}:{normalizedQuery}:{biasCell}` (`autocomplete` is `true` or `false`) | 30 days |
| `geo:reverse:{lat5}:{lng5}` | 30 days |
| `geo:route:{profile}:{hash(coords)}` | 7 days |
| Transitous plan results (`geo:route:transitous:{hash}`) | 1 day |

`normalizedQuery` = trimmed, lower-cased, whitespace collapsed. `biasCell` = lat/lng rounded to 1 decimal, or `none`. `lat5`/`lng5` = rounded to 5 decimals. `profile` in `car|bike|foot|transit`. `hash(coords)` = SHA-256 hex (first 32 chars) of the rounded 5-decimal coordinate list. Transitous quota reservations use separate PostgreSQL tables and do not use `IDistributedCache` keys or TTLs. The default configured limit is 600; the hard limit is 720 per rolling 24 hours. A valid `UserAgentContact` and `UserAgentProduct` are required before external geo requests. Contact configuration does not prove Transitous policy eligibility.

## 11. Mongo

| Item | Value |
|---|---|
| Collection | `TravelItineraries` |
| Cardinality | exactly one document per `EventId` (shared by owner and accepted participants) |
| Indexes | `ux_event_id` unique on `EventId` (only); `ix_owner_user_id` on `OwnerUserId` (listing) |
| Embedded | `Stops[]`, `Legs[]`, `Places[]` arrays inside the document |
| Limits | places 500, stops 200, legs 200 |
| Concurrency | replace filter `Id` + `Version`; `Version` incremented per write |
| Times | stored as UTC instants; Guids as strings (existing `BsonRepresentation(String)` convention) |

Existing `PointOfInterest` on `TravelEvent` stays untouched.

## 12. MCP (existing Node server `src/Defender.Portal.Mcp`)

Pattern (as in `src/tools/portal-tools.ts`): `server.registerTool(name, { title, description, inputSchema, outputSchema: { data: z.unknown() }, annotations }, handler)`; handler starts with `requireScope(context, scope)` (`portal-tools.ts:251`) and calls `executePortalTool(() => context.bff.get|request(path, ..., context.bffToken))`. zod 4. Scopes live in `src/constants.ts` (`PortalMcpScopes`).

New scopes added to `PortalMcpScopes`: `TravelWrite: "mcp:travel:write"`, `TravelDelete: "mcp:travel:delete"`. Reads use existing `mcp:portal:read`. Every remove tool requires `confirm: true` (same as calendar delete, `portal-tools.ts:70-83`, README `src/Defender.Portal.Mcp/README.md:40-75`) and returns an error result otherwise. All times in inputs are ISO 8601 with offset (MCP must send offsets). Coordinates `{ lat, lng }` in tool inputs map to `GeoPointDto`.

Trip create and list reuse existing tools: `defender_portal_calendar_get` (reads the calendar, includes events and their ids; scope `mcp:portal:read`) and `defender_portal_calendar_mutate` with operation creating an event (scope `mcp:calendar:write`). Existing tools verified in `portal-tools.ts:20,51`. No new trip tools.

| Tool | Scope | Input fields | BFF call |
|---|---|---|---|
| defender_portal_travel_itinerary_get | mcp:portal:read | eventId | GET itinerary |
| defender_portal_travel_itinerary_replace | mcp:travel:write | eventId, expectedVersion, defaultTimeZoneId?, stops[], legs[], places[] | PUT itinerary |
| defender_portal_travel_itinerary_validate | mcp:portal:read | eventId, stops[], legs[], places[] | POST validate |
| defender_portal_travel_stop_upsert | mcp:travel:write | eventId, expectedVersion, stop (id optional: absent creates, present updates) | POST or PUT stops |
| defender_portal_travel_stop_remove | mcp:travel:delete | eventId, stopId, expectedVersion, cascade? (default false), confirm | DELETE stops/{id} |
| defender_portal_travel_leg_upsert | mcp:travel:write | eventId, expectedVersion, leg (id optional) | POST or PUT legs |
| defender_portal_travel_leg_remove | mcp:travel:delete | eventId, legId, expectedVersion, confirm | DELETE legs/{id} |
| defender_portal_travel_leg_route | mcp:travel:write | eventId, legId, expectedVersion | POST legs/{id}/route |
| defender_portal_travel_place_upsert | mcp:travel:write | eventId, expectedVersion, place (id optional) | POST or PUT places |
| defender_portal_travel_place_remove | mcp:travel:delete | eventId, placeId, expectedVersion, confirm | DELETE places/{id} |
| defender_portal_travel_geo_search | mcp:portal:read | query, near? `{lat,lng}`, limit? (1..10), lang? | GET geo/search |
| defender_portal_travel_route_preview | mcp:portal:read | mode (TransportMode), points[] (2..25), departAt? | POST geo/route |

Annotations: read tools `readOnlyAnnotations`; write tools `readOnlyHint false, destructiveHint false, idempotentHint false` (upsert) ; replace and remove tools `destructiveHint true`. Ids are `z.guid()` style (reuse `guid`, `isoDate` helpers in `portal-tools.ts`). Tests colocated `src/**/*.test.ts` (node:test + tsx).

### Prompt `travel_plan_guide`

Registered with the MCP prompt API (text outline returned as a user message):

1. Create the trip event: `defender_portal_calendar_mutate` (create event), note `eventId`.
2. Find every stop: `defender_portal_travel_geo_search` per airport, station, hotel, city. Use `suggestedKind`, `timeZoneId`, `location` from results.
3. Build the whole plan once: `defender_portal_travel_itinerary_replace` with `expectedVersion` 0, stops with explicit ids and IANA time zones, legs with mode, times with offsets, places.
4. Check: `defender_portal_travel_itinerary_validate` (or read `warnings` in the replace response).
5. Fix warnings: adjust times or add missing legs with `_leg_upsert`/`_stop_upsert`; always pass the latest `expectedVersion` from the previous response; on 409 re-read with `_itinerary_get`.
6. Optional: `_leg_route` per leg for geometry, `_route_preview` before committing.
7. Rules: times with offset; buffers (flight 120 min, train 20, ferry 30, other 10); Flight and Ferry draw as arcs; never delete without user confirmation (`confirm: true`).

## 13. Worked example: ReplaceItineraryRequest

Home (Warsaw) taxi -> Warsaw Chopin Airport (WAW) flight -> Kutaisi Airport (KUT) transfer -> Tbilisi hotel. Stop `DepartAt` equals the next leg `DepartAt`.

```json
{
  "expectedVersion": 0,
  "defaultTimeZoneId": "Europe/Warsaw",
  "stops": [
    { "id": "11111111-1111-4111-8111-111111111111", "order": 0, "name": "Home, Warsaw", "kind": "Home",
      "location": { "lat": 52.2297, "lng": 21.0122 }, "address": "Warsaw, Poland",
      "timeZoneId": "Europe/Warsaw", "arriveAt": null, "departAt": "2026-12-10T05:00:00+01:00",
      "notes": null, "hotelRef": null },
    { "id": "22222222-2222-4222-8222-222222222222", "order": 1, "name": "Warsaw Chopin Airport (WAW)", "kind": "Airport",
      "location": { "lat": 52.1657, "lng": 20.9671 }, "address": "Zwirki i Wigury 1, Warsaw",
      "timeZoneId": "Europe/Warsaw", "arriveAt": "2026-12-10T05:35:00+01:00", "departAt": "2026-12-10T07:55:00+01:00",
      "notes": "Terminal A", "hotelRef": null },
    { "id": "33333333-3333-4333-8333-333333333333", "order": 2, "name": "Kutaisi International Airport (KUT)", "kind": "Airport",
      "location": { "lat": 42.1767, "lng": 42.4826 }, "address": "Kutaisi, Georgia",
      "timeZoneId": "Asia/Tbilisi", "arriveAt": "2026-12-10T14:40:00+04:00", "departAt": "2026-12-10T15:30:00+04:00",
      "notes": null, "hotelRef": null },
    { "id": "44444444-4444-4444-8444-444444444444", "order": 3, "name": "Hotel in Tbilisi", "kind": "Hotel",
      "location": { "lat": 41.6938, "lng": 44.8015 }, "address": "Old Tbilisi, Georgia",
      "timeZoneId": "Asia/Tbilisi", "arriveAt": "2026-12-10T19:30:00+04:00", "departAt": "2026-12-14T11:00:00+04:00",
      "notes": "Check-in after 14:00", "hotelRef": "BKG-EXAMPLE-001" }
  ],
  "legs": [
    { "id": "aaaaaaa1-0000-4000-8000-000000000001", "fromStopId": "11111111-1111-4111-8111-111111111111",
      "toStopId": "22222222-2222-4222-8222-222222222222", "mode": "Taxi",
      "departAt": "2026-12-10T05:00:00+01:00", "arriveAt": "2026-12-10T05:35:00+01:00",
      "carrier": null, "number": null, "bookingRef": null, "bookingUrl": null,
      "costAmount": 80, "currencyCode": "PLN", "distanceMeters": null, "durationSeconds": null,
      "geometry": null, "routeSource": null, "status": "Planned", "notes": null },
    { "id": "aaaaaaa2-0000-4000-8000-000000000002", "fromStopId": "22222222-2222-4222-8222-222222222222",
      "toStopId": "33333333-3333-4333-8333-333333333333", "mode": "Flight",
      "departAt": "2026-12-10T07:55:00+01:00", "arriveAt": "2026-12-10T14:40:00+04:00",
      "carrier": "Wizz Air", "number": "W6 0000", "bookingRef": "ABC123", "bookingUrl": "https://example.com/booking/ABC123",
      "costAmount": 249.90, "currencyCode": "PLN", "distanceMeters": null, "durationSeconds": null,
      "geometry": null, "routeSource": "GreatCircle", "status": "Booked", "notes": null },
    { "id": "aaaaaaa3-0000-4000-8000-000000000003", "fromStopId": "33333333-3333-4333-8333-333333333333",
      "toStopId": "44444444-4444-4444-8444-444444444444", "mode": "Transfer",
      "departAt": "2026-12-10T15:30:00+04:00", "arriveAt": "2026-12-10T19:30:00+04:00",
      "carrier": "Georgian Bus", "number": null, "bookingRef": null, "bookingUrl": null,
      "costAmount": 60, "currencyCode": "GEL", "distanceMeters": null, "durationSeconds": null,
      "geometry": null, "routeSource": null, "status": "Idea", "notes": "Minibus or private transfer, about 4 h" }
  ],
  "places": [
    { "id": "bbbbbbb1-0000-4000-8000-000000000001", "name": "Narikala Fortress", "location": { "lat": 41.6878, "lng": 44.8083 },
      "category": "sight", "nearStopId": "44444444-4444-4444-8444-444444444444",
      "plannedStart": "2026-12-11T10:00:00+04:00", "plannedDurationMinutes": 120, "isMustVisit": true,
      "isVisited": false, "url": "https://example.com/narikala", "notes": null },
    { "id": "bbbbbbb2-0000-4000-8000-000000000002", "name": "Rustaveli Avenue", "location": { "lat": 41.6975, "lng": 44.7990 },
      "category": "walk", "nearStopId": "44444444-4444-4444-8444-444444444444",
      "plannedStart": null, "plannedDurationMinutes": 90, "isMustVisit": false,
      "isVisited": false, "url": null, "notes": "Evening stroll" }
  ]
}
```

Expected response: 200, `TravelItineraryDto` with `version = 1`, legs 1 and 3 routed (`FossgisOsrm` for the taxi, `Straight` or `FossgisOsrm` for the transfer), leg 2 `GreatCircle` geometry, timeline Stay/Travel segments contiguous (no gaps), airport buffer 140 min (>= 120), no warnings except possibly `StopOutsideTripDates` if the event dates differ.

## 14. Ownership and parallel split

Writers must stay inside their folders. Service root `S = src/Defender.TravelCalendarService/src`.

| Milestone | Owns (exact folders and files) |
|---|---|
| M1 Domain, Application, WebApi | `S/Domain/Entities/TravelItinerary*.cs` (new), `S/Domain/Enums/` (new itinerary enums), `S/Domain/Services/` (new timeline and warning services), `S/Domain/ValueObjects/` (new GeoPoint etc.); `S/Application/DTOs/Itinerary/`, `S/Application/Models/Requests/Itinerary/`, `S/Application/Services/Itinerary/`, `S/Application/Common/Interfaces/Services/` (itinerary interfaces and `IGeoService` abstraction only), `S/Application/Common/Interfaces/Repositories/` (itinerary repo interface), `S/Application/ConfigureServices.cs`; `S/Infrastructure/Repositories/TravelItineraryRepository.cs` and its Mongo index setup, `S/Infrastructure/ConfigureServices.cs` (repository registration only); `S/WebApi/Controllers/V1/TravelItineraryController.cs`; `S/Tests/Domain/Itinerary/`, `S/Tests/Services/Itinerary/`, `S/Tests/Validators/`, `S/Tests/Controllers/`. Also owns the service `README.md` and `AGENTS.md` (`src/Defender.TravelCalendarService/`). M1 provides a stub `IGeoService` so geo endpoints compile. |
| M2 Geo and cache | `S/Infrastructure/Geo/` (providers: Photon, Nominatim, FossgisOsrm, Transitous, GreatCircle, polyline6 codec and simplifier, rate limiters, cache decorators), `S/Tests/Infrastructure/Clients/` and `S/Tests/Infrastructure/Geo/`, `S/WebApi/Controllers/V1/TravelGeoController.cs`, cache and HttpClient wiring in a new file `S/Infrastructure/GeoServiceCollectionExtensions.cs` (one call line in `S/Infrastructure/ConfigureServices.cs` is the only shared-file touch, coordinate with M1), `S/WebApi/appsettings*.json` (geo and `DistributedCacheOptions` sections), `src/Defender.AppHost/AppHostConfiguration.cs` (single line: `UsesPostgres: true` on `travel-calendar`), `secrets/` template entry for `DistributedCacheConnectionString` if missing. |
| M3 Portal BFF and MCP | `src/Defender.Portal/src/WebUI/Controllers/V1/TravelItineraryController.cs` (new), `src/Defender.Portal/src/Application/` and `src/Defender.Portal/src/Infrastructure/` travel itinerary client, wrapper and DTO files (new files only, named `TravelItinerary*` and `TravelGeo*`), Portal tests for them; `src/Defender.Portal.Mcp/src/tools/travel-tools.ts` and `travel-tools.test.ts` (new), `src/Defender.Portal.Mcp/src/constants.ts` (new scopes), `src/Defender.Portal.Mcp/src/tools/portal-tools.ts` (one registration call only), `src/Defender.Portal.Mcp/README.md` (scope and tool table). |
| M4 ClientApp UI | `src/Defender.Portal/src/WebUI/ClientApp/src/content/appPages/TravelPlanner/` (new, all components, hooks, API client, mocks, tests), `ClientApp/package.json` and lockfile (pinned `maplibre-gl@6.15.0` and `@vis.gl/react-maplibre@8.1.3`, exact versions, no caret), route registration file for the new page (single line), locale strings for travel planner keys. Uses a mock API until M1/M3 land. |

Rules: no milestone edits files owned by another; shared files (`Infrastructure/ConfigureServices.cs`, `portal-tools.ts`) take a single-line registration only, merged in order M1, M2, M3. Contract changes go through this file first. Coordination topic in Parley `#travel-planner-extension-for-travelcalendarservice`.

## 15. Open questions

- OQ1: participant write access (section 6). v1 owner only.
- OQ2 (resolved): Portal uses `api/travelcalendar/...` prefix, see section 5.
- OQ3: contact string for the User-Agent of FOSSGIS, Photon, Nominatim and Transitous (needs a real contact email or URL).
- OQ4: Transitous is for open-source, non-commercial use; confirm the Defender project qualifies.
- OQ5: `maplibre-gl@6.15.0` is pinned although 6.16.0 exists (published less than two weeks before freeze); bump after soak.
