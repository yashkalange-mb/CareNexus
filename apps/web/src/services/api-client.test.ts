import MockAdapter from 'axios-mock-adapter';
import { describe, expect, it, vi } from 'vitest';
import { apiClient, onSessionExpired, resetCsrfToken } from './api-client';
import { ApiError } from './api-error';

describe('apiClient', () => {
  it('fetches a CSRF token once and sends it on mutations, never touching web storage', async () => {
    const mock = new MockAdapter(apiClient);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    mock.onGet('/auth/csrf').reply(200, { csrfToken: 'tok-1' });
    mock.onPost('/things').reply((config) => [200, { csrf: config.headers?.['X-CSRF-Token'] }]);
    resetCsrfToken();
    const a = await apiClient.post('/things', {});
    const b = await apiClient.post('/things', {});
    expect(a.data.csrf).toBe('tok-1');
    expect(b.data.csrf).toBe('tok-1');
    expect(mock.history.get.filter((r) => r.url === '/auth/csrf')).toHaveLength(1);
    expect(setItem).not.toHaveBeenCalled();
    mock.restore();
  });

  it('normalises errors and notifies listeners on 401', async () => {
    const mock = new MockAdapter(apiClient);
    mock.onGet('/private').reply(401, {
      statusCode: 401,
      code: 'UNAUTHENTICATED',
      message: 'Authentication required',
      correlationId: 'c-1',
    });
    const listener = vi.fn();
    const off = onSessionExpired(listener);
    await expect(apiClient.get('/private')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
      correlationId: 'c-1',
    });
    await expect(apiClient.get('/private')).rejects.toBeInstanceOf(ApiError);
    expect(listener).toHaveBeenCalled();
    off();
    mock.restore();
  });
});
