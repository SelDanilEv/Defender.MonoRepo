import { exampleItinerary, exampleSearchResults } from "./exampleItinerary";

const MOCK_QUERY_PARAMETER = "plannerMock";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const installPlannerMockIfRequested = () => {
  if (!new URLSearchParams(window.location.search).has(MOCK_QUERY_PARAMETER)) return;

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, window.location.origin);
    if (url.pathname.toLowerCase().endsWith("/authorization/check")) return json({});
    if (!url.pathname.toLowerCase().startsWith("/api/travelcalendar/")) return realFetch(input, init);

    if (url.pathname.includes("/geo/search")) {
      const query = (url.searchParams.get("q") ?? "").toLowerCase();
      return json(exampleSearchResults.filter((result) => result.name.toLowerCase().includes(query)));
    }
    if (url.pathname.includes("/geo/reverse")) return json(exampleSearchResults[0]);
    return json(exampleItinerary);
  };
};
