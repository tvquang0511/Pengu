import os from "node:os";

export const DEFAULT_OWNER_ID = "default";
export const SYSTEM_OWNER_ID = "system";

export function resolveOwnerId(
  headerValue?: string | string[] | null,
): string {
  const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  const trimmed = (raw ?? "").trim();
  if (trimmed && /^[a-zA-Z0-9_-]{1,80}$/.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_OWNER_ID;
}

export function resolveSocialPublishQueueName(): string {
  const explicit = (process.env.SOCIAL_PUBLISH_QUEUE_NAME ?? "").trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV === "production") {
    return "social-publishing-prod";
  }
  const host = os
    .hostname()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 24);
  return `social-publishing-local-${host || "dev"}`;
}

export const SOCIAL_PUBLISH_QUEUE_NAME = resolveSocialPublishQueueName();
