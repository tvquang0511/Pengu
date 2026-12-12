export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export class ApiError extends Error {
  readonly statusCode: number;
  readonly errorCode?: string;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(params: {
    statusCode: number;
    message: string;
    errorCode?: string;
    requestId?: string;
    details?: unknown;
  }) {
    super(params.message);
    this.name = "ApiError";
    this.statusCode = params.statusCode;
    this.errorCode = params.errorCode;
    this.requestId = params.requestId;
    this.details = params.details;
  }
}

export async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const rawText = await response.text().catch(() => "");
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    const rawMessage = parsed?.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(", ")
      : typeof rawMessage === "string" && rawMessage.trim().length > 0
        ? rawMessage
        : rawText || response.statusText || "Yêu cầu thất bại";

    throw new ApiError({
      statusCode: response.status,
      message,
      errorCode:
        typeof parsed?.errorCode === "string" ? parsed.errorCode : undefined,
      requestId:
        typeof parsed?.requestId === "string"
          ? parsed.requestId
          : (response.headers.get("x-request-id") ?? undefined),
      details: parsed?.details ?? parsed?.issues,
    });
  }

  return response.json() as Promise<T>;
}

export async function downloadFileFromApi(
  url: string,
  fallbackFileName: string,
): Promise<void> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    const rawText = await response.text().catch(() => "");
    let message = rawText || response.statusText || "Không thể tải file";
    try {
      const parsed = JSON.parse(rawText) as { message?: string | string[] };
      if (Array.isArray(parsed.message)) {
        message = parsed.message.join(", ");
      } else if (typeof parsed.message === "string" && parsed.message.trim()) {
        message = parsed.message;
      }
    } catch {
      // keep rawText
    }
    throw new ApiError({
      statusCode: response.status,
      message,
      requestId: response.headers.get("x-request-id") ?? undefined,
    });
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] || fallbackFileName;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
