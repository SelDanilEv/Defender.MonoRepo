import { PortalBffError } from "./services/portal-bff-client.js";

export function jsonResult(payload: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload) }],
    structuredContent: { data: payload },
  };
}

export function errorResult(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true,
  };
}

export async function executePortalTool(action: () => Promise<unknown>) {
  try {
    return jsonResult(await action());
  } catch (error) {
    if (error instanceof PortalBffError) {
      return errorResult(JSON.stringify({
        status: error.status,
        ...(error.code === undefined ? {} : { code: error.code }),
        detail: error.detail,
        ...(error.currentVersion === undefined ? {} : { currentVersion: error.currentVersion }),
      }));
    }

    const message = error instanceof Error ? error.message : "Portal BFF request failed.";
    return errorResult(`${message} Check Portal access and request parameters.`);
  }
}
