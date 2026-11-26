import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { PortalMcpScopes } from "../constants.js";
import type { PortalBffClient } from "../services/portal-bff-client.js";
import { errorResult, executePortalTool } from "../tool-results.js";

export interface GarageToolContext {
  bff: PortalBffClient;
  bffToken: string;
  scopes: Set<string>;
}

export const garageHistoryTypes = ["Maintenance", "Repair", "Tire", "Other", "Accident"] as const;
export const garageCurrencies = ["USD", "EUR", "GEL", "PLN", "RUB", "BYN"] as const;

const guid = z.guid();
const isoDate = z.iso.date();
const nullableText = (maxLength: number) => z.string().max(maxLength).nullable().optional();
const nullableDate = isoDate.nullable().optional();
const odometerKm = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const vinPattern = /^[A-HJ-NPR-Z0-9]{17}$/;

const pagingInput = {
  page: z.number().int().min(0).optional().describe("Zero-based page. Portal default is 0."),
  pageSize: z.number().int().min(1).max(100).optional().describe("Page size 1-100. Portal default is 25."),
};

const vehicleFields = {
  displayName: z.string().min(1).max(100),
  make: z.string().min(1).max(100),
  model: z.string().min(1).max(100),
  year: z.number().int().min(1886).max(new Date().getUTCFullYear() + 1),
  plate: z.string().min(1).max(32),
  vin: z.string().nullable().optional().describe("17 characters, letters I, O, and Q are not allowed. Blank or null clears it."),
};

const maintenanceFields = {
  name: z.string().min(1).max(200),
  intervalMonths: z.number().int().min(1).nullable().optional().describe("Positive. At least one of intervalMonths or intervalThousandKm is required."),
  intervalThousandKm: z.number().int().min(1).nullable().optional().describe("Positive, in thousands of km. At least one of intervalMonths or intervalThousandKm is required."),
  lastDate: nullableDate,
  lastOdometerKm: z.number().int().nullable().optional(),
  manualBaselineDate: nullableDate,
  manualBaselineOdometerKm: odometerKm.nullable().optional(),
};

const historyFields = {
  date: isoDate.describe("Service date, YYYY-MM-DD. Must not be in the future."),
  odometerKm,
  type: z.enum(garageHistoryTypes),
  title: z.string().min(1).max(200),
  notes: nullableText(2000),
  linkedMaintenanceItemIds: z.array(guid).optional().describe("Distinct maintenance item ids of the same vehicle that this record completes."),
  costAmountMinor: z.number().int().min(0).nullable().optional().describe("Cost in minor currency units, for example cents. Requires costCurrency."),
  costCurrency: z.enum(garageCurrencies).nullable().optional().describe("Required together with costAmountMinor."),
};

const insuranceFields = {
  provider: z.string().min(1).max(200),
  policyNumber: nullableText(100),
  coverageType: nullableText(100),
  startDate: isoDate,
  endDate: isoDate.describe("Must not be before startDate."),
  notes: nullableText(2000),
};

const readOnlyAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const writeAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};

const idempotentWriteAnnotations = { ...writeAnnotations, idempotentHint: true };

const destructiveAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
};

const confirmField = z.boolean().describe("Must be true after the user approves this deletion.");

export function registerGarageTools(server: McpServer, context: GarageToolContext): void {
  registerReadTools(server, context);
  registerVehicleWriteTools(server, context);
  registerMaintenanceTools(server, context);
  registerHistoryTools(server, context);
  registerInsuranceTools(server, context);
}

function registerReadTools(server: McpServer, context: GarageToolContext): void {
  server.registerTool("defender_portal_garage_vehicles_list", {
    title: "List My Garage vehicles",
    description: "List vehicles with maintenance status counts and insurance status through the Defender Portal BFF. Archived vehicles are excluded unless includeArchived is true.",
    inputSchema: { includeArchived: z.boolean().optional(), ...pagingInput },
    outputSchema: { data: z.unknown() },
    annotations: readOnlyAnnotations,
  }, async ({ includeArchived, page, pageSize }) => {
    const denied = requireScope(context, PortalMcpScopes.Read);
    if (denied) return denied;
    const query = buildQuery({ includeArchived, page, pageSize });
    return executePortalTool(() => context.bff.get(`${garageBase}/vehicles${query}`, context.bffToken));
  });

  server.registerTool("defender_portal_garage_vehicle_get", {
    title: "Get My Garage vehicle",
    description: "Read one vehicle with its maintenance items and insurance policies.",
    inputSchema: { vehicleId: guid },
    outputSchema: { data: z.unknown() },
    annotations: readOnlyAnnotations,
  }, async ({ vehicleId }) => {
    const denied = requireScope(context, PortalMcpScopes.Read);
    if (denied) return denied;
    return executePortalTool(() => context.bff.get(vehiclePath(vehicleId), context.bffToken));
  });

  server.registerTool("defender_portal_garage_maintenance_list", {
    title: "List vehicle maintenance items",
    description: "List maintenance items of a vehicle with next due date, next odometer, and status.",
    inputSchema: { vehicleId: guid },
    outputSchema: { data: z.unknown() },
    annotations: readOnlyAnnotations,
  }, async ({ vehicleId }) => {
    const denied = requireScope(context, PortalMcpScopes.Read);
    if (denied) return denied;
    return executePortalTool(() => context.bff.get(`${vehiclePath(vehicleId)}/maintenance`, context.bffToken));
  });

  server.registerTool("defender_portal_garage_history_list", {
    title: "List vehicle service history",
    description: "List service history records of a vehicle, including repairs and accidents, one page at a time.",
    inputSchema: { vehicleId: guid, ...pagingInput },
    outputSchema: { data: z.unknown() },
    annotations: readOnlyAnnotations,
  }, async ({ vehicleId, page, pageSize }) => {
    const denied = requireScope(context, PortalMcpScopes.Read);
    if (denied) return denied;
    const query = buildQuery({ page, pageSize });
    return executePortalTool(() => context.bff.get(`${vehiclePath(vehicleId)}/history${query}`, context.bffToken));
  });

  server.registerTool("defender_portal_garage_insurance_list", {
    title: "List vehicle insurance policies",
    description: "List insurance policies of a vehicle with their status.",
    inputSchema: { vehicleId: guid },
    outputSchema: { data: z.unknown() },
    annotations: readOnlyAnnotations,
  }, async ({ vehicleId }) => {
    const denied = requireScope(context, PortalMcpScopes.Read);
    if (denied) return denied;
    return executePortalTool(() => context.bff.get(`${vehiclePath(vehicleId)}/insurance`, context.bffToken));
  });
}

function registerVehicleWriteTools(server: McpServer, context: GarageToolContext): void {
  server.registerTool("defender_portal_garage_vehicle_upsert", {
    title: "Create or update My Garage vehicle",
    description: "Create a vehicle when vehicleId is absent, or replace that vehicle's identity fields when vehicleId is present. Requires mcp:garage:write.",
    inputSchema: { vehicleId: guid.optional(), ...vehicleFields },
    outputSchema: { data: z.unknown() },
    annotations: writeAnnotations,
  }, async ({ vehicleId, ...vehicle }) => {
    const denied = requireScope(context, PortalMcpScopes.GarageWrite);
    if (denied) return denied;
    const invalid = validateVin(vehicle.vin);
    if (invalid) return invalid;
    const body = { ...vehicle, vin: normalizeVin(vehicle.vin) };
    return executePortalTool(() => vehicleId === undefined
      ? context.bff.request(`${garageBase}/vehicles`, jsonRequest("POST", body), context.bffToken)
      : context.bff.request(vehiclePath(vehicleId), jsonRequest("PUT", body), context.bffToken));
  });

  server.registerTool("defender_portal_garage_vehicle_archive", {
    title: "Archive My Garage vehicle",
    description: "Archive a vehicle. It can be restored with defender_portal_garage_vehicle_unarchive. Requires mcp:garage:write.",
    inputSchema: { vehicleId: guid },
    outputSchema: { data: z.unknown() },
    annotations: idempotentWriteAnnotations,
  }, async ({ vehicleId }) => {
    const denied = requireScope(context, PortalMcpScopes.GarageWrite);
    if (denied) return denied;
    return executePortalTool(() => context.bff.request(`${vehiclePath(vehicleId)}/archive`, { method: "POST" }, context.bffToken));
  });

  server.registerTool("defender_portal_garage_vehicle_unarchive", {
    title: "Unarchive My Garage vehicle",
    description: "Restore an archived vehicle. Requires mcp:garage:write.",
    inputSchema: { vehicleId: guid },
    outputSchema: { data: z.unknown() },
    annotations: idempotentWriteAnnotations,
  }, async ({ vehicleId }) => {
    const denied = requireScope(context, PortalMcpScopes.GarageWrite);
    if (denied) return denied;
    return executePortalTool(() => context.bff.request(`${vehiclePath(vehicleId)}/unarchive`, { method: "POST" }, context.bffToken));
  });
}

function registerMaintenanceTools(server: McpServer, context: GarageToolContext): void {
  server.registerTool("defender_portal_garage_maintenance_upsert", {
    title: "Create or update maintenance item",
    description: "Create a maintenance item when maintenanceId is absent, or replace that item when maintenanceId is present. Requires mcp:garage:write.",
    inputSchema: { vehicleId: guid, maintenanceId: guid.optional(), ...maintenanceFields },
    outputSchema: { data: z.unknown() },
    annotations: writeAnnotations,
  }, async ({ vehicleId, maintenanceId, ...item }) => {
    const denied = requireScope(context, PortalMcpScopes.GarageWrite);
    if (denied) return denied;
    if (item.intervalMonths == null && item.intervalThousandKm == null) {
      return errorResult("At least one of intervalMonths or intervalThousandKm is required.");
    }
    const path = `${vehiclePath(vehicleId)}/maintenance`;
    return executePortalTool(() => maintenanceId === undefined
      ? context.bff.request(path, jsonRequest("POST", item), context.bffToken)
      : context.bff.request(`${path}/${maintenanceId}`, jsonRequest("PUT", item), context.bffToken));
  });

  server.registerTool("defender_portal_garage_maintenance_delete", {
    title: "Delete maintenance item",
    description: "Delete a maintenance item. Requires mcp:garage:delete and confirm=true.",
    inputSchema: { vehicleId: guid, maintenanceId: guid, confirm: confirmField },
    outputSchema: { data: z.unknown() },
    annotations: destructiveAnnotations,
  }, async ({ vehicleId, maintenanceId, confirm }) => {
    const denied = requireDeleteConfirmation(context, confirm);
    if (denied) return denied;
    return deleteResource(context, `${vehiclePath(vehicleId)}/maintenance/${maintenanceId}`);
  });
}

function registerHistoryTools(server: McpServer, context: GarageToolContext): void {
  server.registerTool("defender_portal_garage_history_upsert", {
    title: "Create or update service history record",
    description: "Create a service history record when historyId is absent, or replace that record when historyId is present. Use type Accident or Repair for accident repair works. Requires mcp:garage:write.",
    inputSchema: { vehicleId: guid, historyId: guid.optional(), ...historyFields },
    outputSchema: { data: z.unknown() },
    annotations: writeAnnotations,
  }, async ({ vehicleId, historyId, ...record }) => {
    const denied = requireScope(context, PortalMcpScopes.GarageWrite);
    if (denied) return denied;
    if ((record.costAmountMinor == null) !== (record.costCurrency == null)) {
      return errorResult("costAmountMinor and costCurrency must be set together.");
    }
    const body = {
      ...record,
      linkedMaintenanceItemIds: record.linkedMaintenanceItemIds ?? [],
      costAmountMinor: record.costAmountMinor ?? null,
      costCurrency: record.costCurrency ?? null,
    };
    const path = `${vehiclePath(vehicleId)}/history`;
    return executePortalTool(() => historyId === undefined
      ? context.bff.request(path, jsonRequest("POST", body), context.bffToken)
      : context.bff.request(`${path}/${historyId}`, jsonRequest("PUT", body), context.bffToken));
  });

  server.registerTool("defender_portal_garage_history_delete", {
    title: "Delete service history record",
    description: "Delete a service history record. Requires mcp:garage:delete and confirm=true.",
    inputSchema: { vehicleId: guid, historyId: guid, confirm: confirmField },
    outputSchema: { data: z.unknown() },
    annotations: destructiveAnnotations,
  }, async ({ vehicleId, historyId, confirm }) => {
    const denied = requireDeleteConfirmation(context, confirm);
    if (denied) return denied;
    return deleteResource(context, `${vehiclePath(vehicleId)}/history/${historyId}`);
  });
}

function registerInsuranceTools(server: McpServer, context: GarageToolContext): void {
  server.registerTool("defender_portal_garage_insurance_upsert", {
    title: "Create or update insurance policy",
    description: "Create an insurance policy when insuranceId is absent, or replace that policy when insuranceId is present. Requires mcp:garage:write.",
    inputSchema: { vehicleId: guid, insuranceId: guid.optional(), ...insuranceFields },
    outputSchema: { data: z.unknown() },
    annotations: writeAnnotations,
  }, async ({ vehicleId, insuranceId, ...policy }) => {
    const denied = requireScope(context, PortalMcpScopes.GarageWrite);
    if (denied) return denied;
    if (policy.startDate > policy.endDate) return errorResult("startDate must not be after endDate.");
    const path = `${vehiclePath(vehicleId)}/insurance`;
    return executePortalTool(() => insuranceId === undefined
      ? context.bff.request(path, jsonRequest("POST", policy), context.bffToken)
      : context.bff.request(`${path}/${insuranceId}`, jsonRequest("PUT", policy), context.bffToken));
  });

  server.registerTool("defender_portal_garage_insurance_delete", {
    title: "Delete insurance policy",
    description: "Delete an insurance policy. Requires mcp:garage:delete and confirm=true.",
    inputSchema: { vehicleId: guid, insuranceId: guid, confirm: confirmField },
    outputSchema: { data: z.unknown() },
    annotations: destructiveAnnotations,
  }, async ({ vehicleId, insuranceId, confirm }) => {
    const denied = requireDeleteConfirmation(context, confirm);
    if (denied) return denied;
    return deleteResource(context, `${vehiclePath(vehicleId)}/insurance/${insuranceId}`);
  });
}

const garageBase = "/api/my-garage";

function vehiclePath(vehicleId: string): string {
  return `${garageBase}/vehicles/${vehicleId}`;
}

function buildQuery(values: Record<string, boolean | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) query.set(key, String(value));
  }
  return query.size ? `?${query}` : "";
}

function requireScope(context: GarageToolContext, scope: string) {
  return context.scopes.has(scope) ? undefined : errorResult(`Missing required Portal OAuth scope: ${scope}.`);
}

function requireDeleteConfirmation(context: GarageToolContext, confirm: boolean | undefined) {
  const denied = requireScope(context, PortalMcpScopes.GarageDelete);
  if (denied) return denied;
  return confirm === true ? undefined : errorResult("Deletion requires confirm=true.");
}

function deleteResource(context: GarageToolContext, path: string) {
  return executePortalTool(async () => {
    await context.bff.request(path, { method: "DELETE" }, context.bffToken);
    return { deleted: true };
  });
}

function jsonRequest(method: "POST" | "PUT", body: unknown): RequestInit {
  return {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

function normalizeVin(vin: string | null | undefined): string | null {
  const value = vin?.trim().toUpperCase();
  return value ? value : null;
}

function validateVin(vin: string | null | undefined) {
  const value = normalizeVin(vin);
  return value === null || vinPattern.test(value) ? undefined : errorResult("vin must be 17 characters without I, O, or Q.");
}
