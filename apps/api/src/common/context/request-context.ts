import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextData {
  correlationId?: string;
}

const storage = new AsyncLocalStorage<RequestContextData>();

/** Per-request context (currently the correlation id) available to services without threading `req` through. */
export const RequestContext = {
  run<T>(data: RequestContextData, fn: () => T): T {
    return storage.run(data, fn);
  },
  get correlationId(): string | undefined {
    return storage.getStore()?.correlationId;
  },
};
