import assert from "node:assert/strict";
import test from "node:test";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { registerPortalTools } from "./portal-tools.js";
import type { PortalBffClient } from "../services/portal-bff-client.js";

const vehicleId = "00000000-0000-0000-0000-000000000011";
const maintenanceId = "00000000-0000-0000-0000-000000000012";
const historyId = "00000000-0000-0000-0000-000000000013";
const insuranceId = "00000000-0000-0000-0000-000000000014";
const vehicleBase = `/api/my-garage/vehicles/${vehicleId}`;

const garageToolNames = [
  "defender_portal_garage_vehicles_list",
  "defender_portal_garage_vehicle_get",
  "defender_portal_garage_maintenance_list",
  "defender_portal_garage_history_list",
  "defender_portal_garage_insurance_list",
  "defender_portal_garage_vehicle_upsert",
  "defender_portal_garage_vehicle_archive",
  "defender_portal_garage_vehicle_unarchive",
  "defender_portal_garage_maintenance_upsert",
  "defender_portal_garage_maintenance_delete",
  "defender_portal_garage_history_upsert",
  "defender_portal_garage_history_delete",
  "defender_portal_garage_insurance_upsert",
  "defender_portal_garage_insurance_delete",
] as const;

const deleteToolNames = [
  "defender_portal_garage_maintenance_delete",
  "defender_portal_garage_history_delete",
  "defender_portal_garage_insurance_delete",
] as const;

interface BffCall {
  path: string;
  init: RequestInit;
  accessToken: string;
}

interface ToolResult {
  content?: Array<{ type: string; text: string }>;
  isError?: boolean;
}

interface ToolRegistration {
  config: { inputSchema?: Record<string, z.ZodType>; annotations?: Record<string, boolean> };
  handler: (input: Record<string, unknown>) => Promise<unknown>;
}

function createHarness(scopes: readonly string[] = ["mcp:portal:read", "mcp:garage:write", "mcp:garage:delete"]) {
  const calls: BffCall[] = [];
  const tools = new Map<string, ToolRegistration>();
  const bff = {
    get: async (path: string, accessToken: string) => {
      calls.push({ path, init: { method: "GET" }, accessToken });
      return { path };
    },
    request: async (path: string, init: RequestInit, accessToken: string) => {
      calls.push({ path, init, accessToken });
      return init.method === "DELETE" ? undefined : { path };
    },
  } as unknown as PortalBffClient;
  const server = {
    registerTool: (name: string, config: unknown, handler: unknown) => {
      tools.set(name, { config: config as ToolRegistration["config"], handler: handler as ToolRegistration["handler"] });
    },
    registerPrompt: () => undefined,
  } as unknown as McpServer;

  registerPortalTools(server, { bff, bffToken: "test-bff-token", scopes: new Set(scopes) });
  return { calls, tools };
}

type Harness = ReturnType<typeof createHarness>;

function getTool(harness: Harness, name: string): ToolRegistration {
  const registration = harness.tools.get(name);
  assert.ok(registration, `${name} should be registered`);
  return registration;
}

async function invokeTool(harness: Harness, name: string, input: Record<string, unknown> = {}): Promise<ToolResult> {
  return await getTool(harness, name).handler(input) as ToolResult;
}

function parseInput(harness: Harness, name: string, input: unknown) {
  const shape = getTool(harness, name).config.inputSchema;
  assert.ok(shape, `${name} should have an input schema`);
  return z.object(shape).safeParse(input);
}

function jsonBody(call: BffCall): unknown {
  assert.equal(typeof call.init.body, "string");
  return JSON.parse(call.init.body as string);
}

function vehicleInput(overrides: Record<string, unknown> = {}) {
  return {
    displayName: "Family car",
    make: "Skoda",
    model: "Octavia",
    year: 2020,
    plate: "AB-123-CD",
    vin: "TMBJJ7NE0L0123456",
    ...overrides,
  };
}

function maintenanceInput(overrides: Record<string, unknown> = {}) {
  return {
    vehicleId,
    name: "Oil change",
    intervalMonths: 12,
    intervalThousandKm: 15,
    lastDate: "2026-01-10",
    lastOdometerKm: 90000,
    manualBaselineDate: null,
    manualBaselineOdometerKm: null,
    ...overrides,
  };
}

function historyInput(overrides: Record<string, unknown> = {}) {
  return {
    vehicleId,
    date: "2026-11-20",
    odometerKm: 104500,
    type: "Accident",
    title: "Front bumper repair after accident",
    notes: "Body shop quote 1234",
    linkedMaintenanceItemIds: [maintenanceId],
    costAmountMinor: 125050,
    costCurrency: "PLN",
    ...overrides,
  };
}

function insuranceInput(overrides: Record<string, unknown> = {}) {
  return {
    vehicleId,
    provider: "PZU",
    policyNumber: "POL-2026-001",
    coverageType: "Comprehensive",
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    notes: "Includes assistance",
    ...overrides,
  };
}

const writeToolInputs: Array<[string, Record<string, unknown>]> = [
  ["defender_portal_garage_vehicle_upsert", vehicleInput()],
  ["defender_portal_garage_vehicle_archive", { vehicleId }],
  ["defender_portal_garage_vehicle_unarchive", { vehicleId }],
  ["defender_portal_garage_maintenance_upsert", maintenanceInput()],
  ["defender_portal_garage_history_upsert", historyInput()],
  ["defender_portal_garage_insurance_upsert", insuranceInput()],
];

function withoutVehicleId(input: Record<string, unknown>) {
  const { vehicleId: _omitted, ...body } = input;
  return body;
}

test("garageTools_WhenRegistered_ExposeTheExpectedToolNames", () => {
  const harness = createHarness();
  const names = [...harness.tools.keys()].filter((name) => name.startsWith("defender_portal_garage_"));

  assert.deepEqual(names, garageToolNames);
});

test("garageTools_WhenRegistered_UseReadOnlyAndDestructiveAnnotations", () => {
  const harness = createHarness();

  for (const name of garageToolNames.slice(0, 5)) {
    assert.equal(getTool(harness, name).config.annotations?.readOnlyHint, true, name);
  }
  for (const name of deleteToolNames) {
    assert.equal(getTool(harness, name).config.annotations?.destructiveHint, true, name);
  }
});

test("garageVehiclesList_WhenOptionsProvided_MapsQueryParameters", async () => {
  const harness = createHarness();

  await invokeTool(harness, "defender_portal_garage_vehicles_list", { includeArchived: true, page: 2, pageSize: 50 });
  await invokeTool(harness, "defender_portal_garage_vehicles_list", {});

  assert.deepEqual(harness.calls.map((call) => call.path), [
    "/api/my-garage/vehicles?includeArchived=true&page=2&pageSize=50",
    "/api/my-garage/vehicles",
  ]);
  assert.equal(harness.calls[0]?.accessToken, "test-bff-token");
});

test("garageReadTools_WhenAuthorized_MapToPortalRoutes", async () => {
  const harness = createHarness(["mcp:portal:read"]);

  await invokeTool(harness, "defender_portal_garage_vehicle_get", { vehicleId });
  await invokeTool(harness, "defender_portal_garage_maintenance_list", { vehicleId });
  await invokeTool(harness, "defender_portal_garage_history_list", { vehicleId, page: 1, pageSize: 10 });
  await invokeTool(harness, "defender_portal_garage_insurance_list", { vehicleId });

  assert.deepEqual(harness.calls.map((call) => [call.init.method, call.path]), [
    ["GET", vehicleBase],
    ["GET", `${vehicleBase}/maintenance`],
    ["GET", `${vehicleBase}/history?page=1&pageSize=10`],
    ["GET", `${vehicleBase}/insurance`],
  ]);
});

test("garageReadTools_WhenReadScopeIsMissing_ReturnScopeError", async () => {
  const harness = createHarness(["mcp:garage:write"]);

  for (const name of garageToolNames.slice(0, 5)) {
    const result = await invokeTool(harness, name, { vehicleId });
    assert.equal(result.isError, true, name);
    assert.match(result.content?.[0]?.text ?? "", /mcp:portal:read/);
  }
  assert.equal(harness.calls.length, 0);
});

test("garageVehicleUpsert_WhenIdIsAbsent_PostsNormalizedVehicle", async () => {
  const harness = createHarness();

  await invokeTool(harness, "defender_portal_garage_vehicle_upsert", vehicleInput({ vin: " tmbjj7ne0l0123456 " }));

  const call = harness.calls[0]!;
  assert.equal(call.init.method, "POST");
  assert.equal(call.path, "/api/my-garage/vehicles");
  assert.deepEqual(jsonBody(call), vehicleInput());
});

test("garageVehicleUpsert_WhenIdIsPresent_PutsVehicleAndClearsBlankVin", async () => {
  const harness = createHarness();

  await invokeTool(harness, "defender_portal_garage_vehicle_upsert", vehicleInput({ vehicleId, vin: "  " }));

  const call = harness.calls[0]!;
  assert.equal(call.init.method, "PUT");
  assert.equal(call.path, vehicleBase);
  assert.deepEqual(jsonBody(call), vehicleInput({ vin: null }));
});

test("garageVehicleUpsert_WhenVinIsInvalid_RejectsWithoutCallingPortal", async () => {
  const harness = createHarness();

  const result = await invokeTool(harness, "defender_portal_garage_vehicle_upsert", vehicleInput({ vin: "TMBJJ7NE0L012345O" }));

  assert.equal(result.isError, true);
  assert.equal(harness.calls.length, 0);
});

test("garageVehicleArchive_WhenAuthorized_PostsArchiveAndUnarchiveRoutes", async () => {
  const harness = createHarness();

  await invokeTool(harness, "defender_portal_garage_vehicle_archive", { vehicleId });
  await invokeTool(harness, "defender_portal_garage_vehicle_unarchive", { vehicleId });

  assert.deepEqual(harness.calls.map((call) => [call.init.method, call.path, call.init.body]), [
    ["POST", `${vehicleBase}/archive`, undefined],
    ["POST", `${vehicleBase}/unarchive`, undefined],
  ]);
});

test("garageMaintenanceUpsert_WhenIdIsAbsent_PostsMaintenanceBody", async () => {
  const harness = createHarness();

  await invokeTool(harness, "defender_portal_garage_maintenance_upsert", maintenanceInput());

  const call = harness.calls[0]!;
  assert.equal(call.init.method, "POST");
  assert.equal(call.path, `${vehicleBase}/maintenance`);
  assert.deepEqual(jsonBody(call), withoutVehicleId(maintenanceInput()));
});

test("garageMaintenanceUpsert_WhenIdIsPresent_PutsMaintenanceBody", async () => {
  const harness = createHarness();

  await invokeTool(harness, "defender_portal_garage_maintenance_upsert", maintenanceInput({ maintenanceId }));

  const call = harness.calls[0]!;
  assert.equal(call.init.method, "PUT");
  assert.equal(call.path, `${vehicleBase}/maintenance/${maintenanceId}`);
  assert.deepEqual(jsonBody(call), withoutVehicleId(maintenanceInput()));
});

test("garageMaintenanceUpsert_WhenNoIntervalIsGiven_RejectsWithoutCallingPortal", async () => {
  const harness = createHarness();

  const result = await invokeTool(harness, "defender_portal_garage_maintenance_upsert", maintenanceInput({
    intervalMonths: null,
    intervalThousandKm: undefined,
  }));

  assert.equal(result.isError, true);
  assert.equal(harness.calls.length, 0);
});

test("garageHistoryUpsert_WhenCreatingAccidentRecord_PostsEveryField", async () => {
  const harness = createHarness();

  await invokeTool(harness, "defender_portal_garage_history_upsert", historyInput());

  const call = harness.calls[0]!;
  assert.equal(call.init.method, "POST");
  assert.equal(call.path, `${vehicleBase}/history`);
  assert.deepEqual(jsonBody(call), withoutVehicleId(historyInput()));
});

test("garageHistoryUpsert_WhenUpdatingWithoutCost_PutsNullCostAndEmptyLinks", async () => {
  const harness = createHarness();

  await invokeTool(harness, "defender_portal_garage_history_upsert", historyInput({
    historyId,
    linkedMaintenanceItemIds: undefined,
    costAmountMinor: undefined,
    costCurrency: undefined,
  }));

  const call = harness.calls[0]!;
  assert.equal(call.init.method, "PUT");
  assert.equal(call.path, `${vehicleBase}/history/${historyId}`);
  const body = jsonBody(call) as Record<string, unknown>;
  assert.deepEqual(body.linkedMaintenanceItemIds, []);
  assert.equal(body.costAmountMinor, null);
  assert.equal(body.costCurrency, null);
});

test("garageHistoryUpsert_WhenCostPairIsIncomplete_RejectsWithoutCallingPortal", async () => {
  const harness = createHarness();

  const missingCurrency = await invokeTool(harness, "defender_portal_garage_history_upsert", historyInput({ costCurrency: null }));
  const missingAmount = await invokeTool(harness, "defender_portal_garage_history_upsert", historyInput({ costAmountMinor: null }));

  assert.equal(missingCurrency.isError, true);
  assert.equal(missingAmount.isError, true);
  assert.equal(harness.calls.length, 0);
});

test("garageHistoryUpsert_WhenTypeOrCurrencyIsOutsideAllowedValues_FailsSchema", () => {
  const harness = createHarness();

  for (const type of ["Unknown", "Crash", 5]) {
    assert.equal(parseInput(harness, "defender_portal_garage_history_upsert", historyInput({ type })).success, false, String(type));
  }
  for (const costCurrency of ["Unknown", "CZK", "usd"]) {
    assert.equal(parseInput(harness, "defender_portal_garage_history_upsert", historyInput({ costCurrency })).success, false, costCurrency);
  }
  for (const type of ["Maintenance", "Repair", "Tire", "Other", "Accident"]) {
    assert.equal(parseInput(harness, "defender_portal_garage_history_upsert", historyInput({ type })).success, true, type);
  }
});

test("garageInsuranceUpsert_WhenIdIsAbsent_PostsPolicyBody", async () => {
  const harness = createHarness();

  await invokeTool(harness, "defender_portal_garage_insurance_upsert", insuranceInput());

  const call = harness.calls[0]!;
  assert.equal(call.init.method, "POST");
  assert.equal(call.path, `${vehicleBase}/insurance`);
  assert.deepEqual(jsonBody(call), withoutVehicleId(insuranceInput()));
});

test("garageInsuranceUpsert_WhenIdIsPresent_PutsPolicyBody", async () => {
  const harness = createHarness();

  await invokeTool(harness, "defender_portal_garage_insurance_upsert", insuranceInput({ insuranceId }));

  const call = harness.calls[0]!;
  assert.equal(call.init.method, "PUT");
  assert.equal(call.path, `${vehicleBase}/insurance/${insuranceId}`);
  assert.deepEqual(jsonBody(call), withoutVehicleId(insuranceInput()));
});

test("garageInsuranceUpsert_WhenEndDateIsBeforeStartDate_RejectsWithoutCallingPortal", async () => {
  const harness = createHarness();

  const result = await invokeTool(harness, "defender_portal_garage_insurance_upsert", insuranceInput({
    startDate: "2026-12-31",
    endDate: "2026-01-01",
  }));

  assert.equal(result.isError, true);
  assert.equal(harness.calls.length, 0);
});

test("garageInputSchemas_WhenFieldsViolateLimits_FailParsing", () => {
  const harness = createHarness();

  assert.equal(parseInput(harness, "defender_portal_garage_vehicle_upsert", vehicleInput({ year: 1800 })).success, false);
  assert.equal(parseInput(harness, "defender_portal_garage_vehicle_upsert", vehicleInput({ plate: "x".repeat(33) })).success, false);
  assert.equal(parseInput(harness, "defender_portal_garage_history_upsert", historyInput({ date: "20/11/2026" })).success, false);
  assert.equal(parseInput(harness, "defender_portal_garage_history_upsert", historyInput({ costAmountMinor: -1 })).success, false);
  assert.equal(parseInput(harness, "defender_portal_garage_history_upsert", historyInput({ notes: "x".repeat(2001) })).success, false);
  assert.equal(parseInput(harness, "defender_portal_garage_insurance_upsert", insuranceInput({ provider: "" })).success, false);
  assert.equal(parseInput(harness, "defender_portal_garage_insurance_upsert", insuranceInput({ policyNumber: "x".repeat(101) })).success, false);
  assert.equal(parseInput(harness, "defender_portal_garage_maintenance_upsert", maintenanceInput({ intervalMonths: 0 })).success, false);
  assert.equal(parseInput(harness, "defender_portal_garage_vehicles_list", { pageSize: 101 }).success, false);
});

test("garageDeleteTools_WhenConfirmed_DeleteThroughPortalRoutes", async () => {
  const harness = createHarness();

  const results = [
    await invokeTool(harness, "defender_portal_garage_maintenance_delete", { vehicleId, maintenanceId, confirm: true }),
    await invokeTool(harness, "defender_portal_garage_history_delete", { vehicleId, historyId, confirm: true }),
    await invokeTool(harness, "defender_portal_garage_insurance_delete", { vehicleId, insuranceId, confirm: true }),
  ];

  assert.deepEqual(harness.calls.map((call) => [call.init.method, call.path, call.init.body]), [
    ["DELETE", `${vehicleBase}/maintenance/${maintenanceId}`, undefined],
    ["DELETE", `${vehicleBase}/history/${historyId}`, undefined],
    ["DELETE", `${vehicleBase}/insurance/${insuranceId}`, undefined],
  ]);
  for (const result of results) {
    assert.notEqual(result.isError, true);
    assert.deepEqual(JSON.parse(result.content?.[0]?.text ?? "null"), { deleted: true });
  }
});

test("garageDeleteTools_WhenConfirmIsNotTrue_RefuseWithoutCallingPortal", async () => {
  const harness = createHarness();
  const inputs = [
    { vehicleId, maintenanceId },
    { vehicleId, historyId },
    { vehicleId, insuranceId },
  ];

  for (const [index, name] of deleteToolNames.entries()) {
    const omitted = await invokeTool(harness, name, inputs[index]!);
    const declined = await invokeTool(harness, name, { ...inputs[index], confirm: false });
    for (const result of [omitted, declined]) {
      assert.equal(result.isError, true, name);
      assert.match(result.content?.[0]?.text ?? "", /confirm=true/);
    }
  }
  assert.equal(harness.calls.length, 0);
});

test("garageDeleteTools_WhenDeleteScopeIsMissing_RefuseEvenWithConfirm", async () => {
  const harness = createHarness(["mcp:portal:read", "mcp:garage:write"]);
  const inputs = [
    { vehicleId, maintenanceId, confirm: true },
    { vehicleId, historyId, confirm: true },
    { vehicleId, insuranceId, confirm: true },
  ];

  for (const [index, name] of deleteToolNames.entries()) {
    const result = await invokeTool(harness, name, inputs[index]!);
    assert.equal(result.isError, true, name);
    assert.match(result.content?.[0]?.text ?? "", /mcp:garage:delete/);
  }
  assert.equal(harness.calls.length, 0);
});

test("garageWriteTools_WhenWriteScopeIsMissing_RefuseWithoutCallingPortal", async () => {
  const harness = createHarness(["mcp:portal:read", "mcp:garage:delete"]);

  for (const [name, input] of writeToolInputs) {
    const result = await invokeTool(harness, name, input);
    assert.equal(result.isError, true, name);
    assert.match(result.content?.[0]?.text ?? "", /mcp:garage:write/);
  }
  assert.equal(harness.calls.length, 0);
});
