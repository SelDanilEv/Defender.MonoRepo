const maxProblemBodyBytes = 16 * 1024;
const maxProblemCodeLength = 128;
const maxProblemDetailLength = 1024;

export class PortalBffError extends Error {
  public constructor(
    public readonly status: number,
    public readonly detail: string,
    public readonly code?: string,
    public readonly currentVersion?: number,
  ) {
    super(detail);
    this.name = "PortalBffError";
  }
}

export class PortalBffClient {
  public constructor(private readonly portalBaseUrl: string) {}

  public get<T>(path: string, accessToken: string): Promise<T> {
    return this.request<T>(path, { method: "GET" }, accessToken);
  }

  public async exchangeMcpToken(mcpToken: string): Promise<string> {
    const response = await fetch(new URL("/oauth/token-exchange", this.portalBaseUrl), {
      method: "POST",
      headers: { authorization: `Bearer ${mcpToken}`, accept: "application/json" },
    });
    if (!response.ok) throw new Error(`Portal token exchange returned ${response.status}.`);

    const payload = (await response.json()) as { accessToken?: unknown };
    if (typeof payload.accessToken !== "string" || payload.accessToken.length === 0) {
      throw new Error("Portal token exchange returned no access token.");
    }
    return payload.accessToken;
  }

  public async request<T>(path: string, init: RequestInit, accessToken: string): Promise<T> {
    const response = await fetch(new URL(path, this.portalBaseUrl), {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${accessToken}`, accept: "application/json" },
    });
    if (!response.ok) throw await createProblemError(response);
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }
}

async function createProblemError(response: Response): Promise<PortalBffError> {
  const payload = parseProblemDetails(await readBoundedBody(response));
  return new PortalBffError(
    response.status,
    problemDetail(payload?.detail) ?? `Portal BFF returned HTTP ${response.status}.`,
    problemCode(payload?.code),
    currentVersion(payload?.currentVersion),
  );
}

async function readBoundedBody(response: Response): Promise<string | undefined> {
  const body = response.body;
  if (body === null) return "";

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > maxProblemBodyBytes - byteLength) {
        void reader.cancel().catch(() => undefined);
        return undefined;
      }

      chunks.push(value);
      byteLength += value.byteLength;
    }
  } catch {
    return undefined;
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

function parseProblemDetails(body: string | undefined): Record<string, unknown> | undefined {
  if (body === undefined || body.length === 0) return undefined;

  try {
    const payload: unknown = JSON.parse(body);
    return payload !== null && typeof payload === "object" && !Array.isArray(payload)
      ? payload as Record<string, unknown>
      : undefined;
  } catch {
    return undefined;
  }
}

function problemCode(value: unknown): string | undefined {
  return typeof value === "string"
    && value.length <= maxProblemCodeLength
    && /^[A-Za-z][A-Za-z0-9_.-]*$/.test(value)
    ? value
    : undefined;
}

function problemDetail(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const detail = value.trim();
  return detail.length > 0
    && detail.length <= maxProblemDetailLength
    && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(detail)
    ? detail
    : undefined;
}

function currentVersion(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}
