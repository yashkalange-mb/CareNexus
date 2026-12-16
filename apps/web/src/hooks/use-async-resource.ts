import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, isApiError } from '@/services/api-error';

export interface AsyncResource<T> {
  data: T | undefined;
  error: ApiError | undefined;
  loading: boolean;
  /** Re-runs the loader; ignored while a load is already in flight unless `force` is set. */
  refresh: (force?: boolean) => void;
  setData: (updater: (prev: T | undefined) => T | undefined) => void;
}

const toApiError = (e: unknown) => (isApiError(e) ? e : new ApiError(0, 'UNKNOWN_ERROR', 'Something went wrong.'));

interface Settled<T> {
  requestKey?: string;
  data?: T;
  error?: ApiError;
}

/**
 * Minimal data-loading primitive used by domain hooks. `key` identifies the request (include every parameter the
 * loader depends on); when it changes the previous request is aborted and its late result ignored. Exposes loading /
 * error / data states and a de-duplicated `refresh`. Deliberately not a cache — each hook instance owns its data.
 */
export function useAsyncResource<T>(
  key: string,
  loader: (signal: AbortSignal) => Promise<T>,
  options: { enabled?: boolean } = {},
): AsyncResource<T> {
  const enabled = options.enabled ?? true;
  const [nonce, setNonce] = useState(0);
  const requestKey = `${key}#${nonce}`;
  const [settled, setSettled] = useState<Settled<T>>({});
  const loaderRef = useRef(loader);

  useEffect(() => {
    loaderRef.current = loader;
  });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    loaderRef.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setSettled({ requestKey, data });
      },
      (e: unknown) => {
        if (!controller.signal.aborted) setSettled((prev) => ({ requestKey, data: prev.data, error: toApiError(e) }));
      },
    );
    return () => controller.abort();
  }, [requestKey, enabled]);

  const loading = enabled && settled.requestKey !== requestKey;
  const refresh = useCallback(
    (force = false) => {
      if (loading && !force) return;
      setNonce((n) => n + 1);
    },
    [loading],
  );
  const setData = useCallback(
    (updater: (prev: T | undefined) => T | undefined) => setSettled((prev) => ({ ...prev, data: updater(prev.data) })),
    [],
  );

  return { data: settled.data, error: loading ? undefined : settled.error, loading, refresh, setData };
}
