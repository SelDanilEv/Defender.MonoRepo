Defender Portal frontend

## Toolchain

- React 19 with Material UI 9
- Vite 8 and Vitest 4
- TypeScript 6.0.3

TypeScript is intentionally pinned to 6.0.3. TypeScript 7.0.2 is the npm
`latest` release, but `typescript-eslint` 8.63.0 declares support for
TypeScript versions `>=4.8.4 <6.1.0`; npm therefore rejects the TypeScript 7
dependency tree. Upgrade both together after `typescript-eslint` adds support.

MUI X 9.9.0 ships several invalid declaration files when dependency checking
is enabled. Narrow `patch-package` patches under `patches/` correct declaration
visibility, missing queue typing, and invalid extension-point conditionals.
`npm install` applies these patches automatically.

`patch-package` pulls `find-yarn-workspace-root`, whose `micromatch` and `braces` chain has an unpatched
high advisory (GHSA-vfj7-8cjw-p6xm). An npm override points it at the stub in
`vendor/find-yarn-workspace-root`, which is safe because the Portal uses npm without yarn workspaces.

Both date libraries remain intentional: MUI X uses the `date-fns` adapter and
existing tables use its locale/format helpers, while budget and lottery date
arithmetic uses Day.js. Moment and its duplicate runtime cost were removed.

## Quality commands

```shell
npm run typecheck
npm run lint -- --max-warnings=0
npm run test:review:ui
npm run review:ui
npm test
npm run build
npm audit
npx playwright install chromium
npm run test:e2e
```

The UI review compares production-source findings against exact fingerprints in `scripts/review-ui-baseline.json`. New findings fail the gate. Remove baseline entries as existing findings are fixed.

## Trip planner

Route `/travel-calendar/:eventId/planner` (opened from the trip event drawer) edits the itinerary on an OpenFreeMap liberty map with MapLibre GL JS. The API client is `src/api/travelItinerary.ts`, the UI lives in `src/content/appPages/TravelPlanner/`.

- `maplibre-gl` and `@vis.gl/react-maplibre` are pinned to exact versions. MapLibre v6 loads its worker from `maplibre-gl/dist/maplibre-gl-worker.mjs?url` via `setWorkerUrl` (see `TravelPlanner/mapStyle.ts`).
- Without a backend, run `npm run start:aspire` and open the planner with `?plannerMock=1`. In dev builds the fetch mock in `TravelPlanner/mocks/` serves the contract example itinerary. The page still needs a signed-in session in `localStorage` (`defender_apps:state`).
- Layout: on desktop (md+) the vertical timeline is a full-height scrolling left column; the right column holds the map pane (toolbar plus map, about 60% of the column, map at least 400px) above one combined Stops and Trip totals panel that fills the remaining height, or the whole column when the map is hidden. On mobile the map pane, timeline and combined panel stack in that order. Entries sort by instant and keep the timeline model's local date and time zone groups. Rows show time, summary, duration and warnings. Accessible details disclose full date ranges, time zones and continuation notes. Stops, places and trip totals are always expanded in the combined panel. Unscheduled places stay on the map and in the stops list. Search results or map clicks create unsaved Stop/Place drafts; selecting two stops with Connect stops creates an unsaved Leg draft. Save persists the draft; Discard drops it. The contextual inspector opens on the right on desktop and from the bottom on mobile. The map toggle stores its choice in `localStorage` key `travelPlanner:mapVisible`.
- Legs are classified as outbound, return or local by `legDirection.ts` (anchor is the longest-stay Hotel stop, else the stop furthest from the first). Colors and dash patterns come from `legDirectionStyle.ts` and are shared by the map, timeline and stop list.
- Layout and toggle e2e: `e2e/travel-planner-layout.spec.ts` with the Rome fixture in `e2e/fixtures/romeTrip.ts`.
- Geometry audit: `e2e/travel-planner-layout.spec.ts` and `e2e/travel-calendar-layout.spec.ts` check mobile (375x812, touch), tablet (768x1024) and desktop (1440x900) with `e2e/fixtures/layoutAssertions.ts`: no overlapping or touching (under 4px) sibling elements, no clipped text, no horizontal page scroll, buttons at least 40x40 on mobile. Exclusions (map markers, floating labels, stacked text lines, inline text flow) are listed in that helper. Set `LAYOUT_AUDIT_DIR` to write screenshots and JSON results outside the repo. The calendar specs use the mocked API in `e2e/fixtures/travelCalendarBrowser.ts`. Shared mobile touch-target sizing lives in `touchTargetLayout` (`src/components/Buttons/buttonLayouts.ts`).
