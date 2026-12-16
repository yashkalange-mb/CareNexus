import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/api-error';
import { useAsyncResource } from './use-async-resource';

describe('useAsyncResource', () => {
  it('exposes loading then data', async () => {
    const { result } = renderHook(() => useAsyncResource('answer', async () => 42));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toBe(42));
    expect(result.current.loading).toBe(false);
  });

  it('exposes API errors', async () => {
    const { result } = renderHook(() =>
      useAsyncResource('forbidden', async () => {
        throw new ApiError(403, 'FORBIDDEN', 'No access');
      }),
    );
    await waitFor(() => expect(result.current.error?.code).toBe('FORBIDDEN'));
  });

  it('aborts the previous request when dependencies change and ignores its result', async () => {
    const signals: AbortSignal[] = [];
    const loader = vi.fn((id: number) => (signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<number>((resolve) => setTimeout(() => resolve(id), id === 1 ? 30 : 5));
    });
    const { result, rerender } = renderHook(({ id }) => useAsyncResource(`item:${id}`, loader(id)), {
      initialProps: { id: 1 },
    });
    rerender({ id: 2 });
    await waitFor(() => expect(result.current.data).toBe(2));
    expect(signals[0].aborted).toBe(true);
    await new Promise((r) => setTimeout(r, 40));
    expect(result.current.data).toBe(2);
  });

  it('refresh re-runs the loader', async () => {
    let n = 0;
    const { result } = renderHook(() => useAsyncResource('counter', async () => ++n));
    await waitFor(() => expect(result.current.data).toBe(1));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.data).toBe(2));
  });
});
