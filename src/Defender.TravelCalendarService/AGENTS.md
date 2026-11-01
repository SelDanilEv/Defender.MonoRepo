# AGENTS Guide: Defender.TravelCalendarService

User-scoped Q3 2026 travel calendar. Domain invariants live in `src/Domain`, orchestration in `src/Application`, Mongo persistence in `src/Infrastructure`, and HTTP endpoints in `src/WebApi`.

- Build: `dotnet build Defender.TravelCalendarService.sln`
- Test: `dotnet test Defender.TravelCalendarService.sln`
- Run: `dotnet run --project src/WebApi/WebApi.csproj --launch-profile Local`
- Local port: `47064`
- Mongo: `local_Defender_TravelCalendarService.TravelCalendars`
- Itinerary: collection `TravelItineraries` (one document per event, `ux_event_id` unique, `ix_owner_user_id`), routes under `api/V1/travel-calendar/events/{eventId}/itinerary`. Contract: `docs/travel-planner-contract.md`. Optimistic `Version` on every write; times stored as `{ utc, offsetMinutes }`.
- Itinerary tests: `src/Tests/Domain/Itinerary`, `Services/Itinerary`, `Validators`, `Controllers`. No Mongo integration tests; the BSON roundtrip test covers the mapping.
- Geo code: `src/Infrastructure/Geo/` (providers, rate limiters, cache decorators), wiring in `src/Infrastructure/GeoServiceCollectionExtensions.cs`, controller `TravelGeoController`. Options `GeoOptions`; cache needs secret `DistributedCacheConnectionString` (AppHost `UsesPostgres: true`). Tests use a stub `HttpMessageHandler`, never live HTTP. Attribution list is in README.
