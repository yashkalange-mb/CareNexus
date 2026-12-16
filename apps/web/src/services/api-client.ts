import axios, { AxiosError, isCancel, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import { ApiError } from './api-error';

/**
 * Central HTTP client. Authentication relies solely on the HttpOnly session cookie set by the API; nothing
 * authentication-related is ever written to localStorage or sessionStorage. The CSRF token is held in memory only.
 */
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  withCredentials: true,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
});

const SAFE_METHODS = new Set(['get', 'head', 'options']);
let csrfToken: string | null = null;
let csrfRequest: Promise<string> | null = null;

async function getCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken;
  // Deduplicate concurrent fetches.
  csrfRequest ??= apiClient
    .get<{ csrfToken: string }>('/auth/csrf', { skipCsrf: true } as AxiosRequestConfig)
    .then((res) => {
      csrfToken = res.data.csrfToken;
      return csrfToken;
    })
    .finally(() => {
      csrfRequest = null;
    });
  return csrfRequest;
}

/** Called after login/logout because the server binds CSRF tokens to the session. */
export function resetCsrfToken(): void {
  csrfToken = null;
}

type SessionExpiredListener = () => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();
export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

interface CareNexusRequestConfig extends InternalAxiosRequestConfig {
  skipCsrf?: boolean;
  csrfRetried?: boolean;
  skipSessionExpiredHandling?: boolean;
}

apiClient.interceptors.request.use(async (config: CareNexusRequestConfig) => {
  config.headers.set('X-Correlation-Id', crypto.randomUUID());
  const method = (config.method ?? 'get').toLowerCase();
  if (!SAFE_METHODS.has(method) && !config.skipCsrf) {
    config.headers.set('X-CSRF-Token', await getCsrfToken());
  }
  return config;
});

interface ErrorBody {
  statusCode?: number;
  code?: string;
  message?: string;
  correlationId?: string;
  details?: Array<{ path: string; issue: string }>;
}

apiClient.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<ErrorBody>) => {
    if (isCancel(error)) throw error;
    const config = error.config as CareNexusRequestConfig | undefined;
    const status = error.response?.status ?? 0;
    const body = error.response?.data;

    // A stale CSRF token (e.g. after session rotation) is refreshed once and the request retried.
    if (status === 403 && body?.code === 'CSRF_INVALID' && config && !config.csrfRetried) {
      resetCsrfToken();
      config.csrfRetried = true;
      return apiClient.request(config);
    }
    if (status === 401 && !config?.skipSessionExpiredHandling) {
      resetCsrfToken();
      sessionExpiredListeners.forEach((l) => l());
    }
    if (!error.response) {
      throw new ApiError(0, 'NETWORK_ERROR', 'The server could not be reached. Check your connection and try again.');
    }
    throw new ApiError(
      status,
      body?.code ?? 'UNKNOWN_ERROR',
      body?.message ?? 'Request failed',
      body?.correlationId,
      body?.details,
    );
  },
);

declare module 'axios' {
  interface AxiosRequestConfig {
    skipCsrf?: boolean;
    skipSessionExpiredHandling?: boolean;
  }
}
