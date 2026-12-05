import { AsyncLocalStorage } from 'async_hooks';

export interface ProductionContext {
  projectId: string;
  channelId: string;
  role?: string;
}

/** Carries the current production and role through async calls, so costs are attributed without threading ids everywhere. */
export const productionContext = new AsyncLocalStorage<ProductionContext>();

export function currentProduction(): ProductionContext | undefined {
  return productionContext.getStore();
}

export function withRole<T>(role: string, fn: () => Promise<T>): Promise<T> {
  const ctx = productionContext.getStore();
  return ctx ? productionContext.run({ ...ctx, role }, fn) : fn();
}
