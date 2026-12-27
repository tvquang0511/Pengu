import { AsyncLocalStorage } from "node:async_hooks";

export interface AiExecutionContextData {
  ownerId?: string;
  correlationId?: string;
  comicId?: string;
  operation?: string;
  allowBudgetOverride?: boolean;
}

const storage = new AsyncLocalStorage<AiExecutionContextData>();

export function runWithAiContext<T>(
  ctx: AiExecutionContextData,
  fn: () => T,
): T {
  const parent = storage.getStore() ?? {};
  return storage.run({ ...parent, ...ctx }, fn);
}

export function getAiExecutionContext(): AiExecutionContextData {
  return storage.getStore() ?? {};
}
