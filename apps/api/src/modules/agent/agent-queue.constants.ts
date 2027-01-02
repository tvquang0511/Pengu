import os from "node:os";

export function resolveAgentQueueName(): string {
  const explicit = (process.env.AGENT_QUEUE_NAME ?? "").trim();
  if (explicit) return explicit;

  const ns = (process.env.AGENT_QUEUE_NAMESPACE ?? "").trim();
  if (ns) {
    const cleanNs = ns.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 32);
    return `agent-orchestrator-${cleanNs || "custom"}`;
  }

  if (process.env.NODE_ENV === "production") {
    return "agent-orchestrator-prod";
  }

  const host = os
    .hostname()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 24);
  return `agent-orchestrator-local-${host || "dev"}`;
}

export const AGENT_QUEUE_NAME = resolveAgentQueueName();
