import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';

type Method = 'post' | 'patch' | 'put' | 'delete';

export type PendingResponse = Promise<request.Response> & { expect(status: number): Promise<request.Response> };

/** Adds supertest-style `.expect(status)` to an async request, with the body in the failure message. */
function withExpect(p: Promise<request.Response>): PendingResponse {
  return Object.assign(p, {
    expect: async (status: number) => {
      const res = await p;
      if (res.status !== status) throw new Error(`Expected ${status}, got ${res.status}: ${JSON.stringify(res.body)}`);
      return res;
    },
  });
}

/**
 * Browser-like API client: keeps cookies (session + CSRF) like a browser and attaches the in-memory CSRF token to
 * state-changing requests, exactly as the React client does.
 */
export class TestClient {
  readonly agent: TestAgent;
  private csrf?: string;

  constructor(app: NestExpressApplication) {
    this.agent = request.agent(app.getHttpServer());
  }

  get(path: string) {
    return this.agent.get(`/api/v1${path}`);
  }

  send(method: Method, path: string, body?: object): PendingResponse {
    return withExpect(
      (async () => {
        if (!this.csrf) await this.refreshCsrf();
        return this.agent[method](`/api/v1${path}`).set('X-CSRF-Token', this.csrf!).send(body);
      })(),
    );
  }

  post(path: string, body?: object) {
    return this.send('post', path, body);
  }
  patch(path: string, body?: object) {
    return this.send('patch', path, body);
  }
  delete(path: string) {
    return this.send('delete', path);
  }

  async refreshCsrf(): Promise<void> {
    const res = await this.agent.get('/api/v1/auth/csrf').expect(200);
    this.csrf = res.body.csrfToken;
  }

  /** Logs in; the session id rotates so the CSRF token is refreshed afterwards (as the SPA does). */
  login(email: string, password: string): PendingResponse {
    return withExpect(
      this.post('/auth/login', { email, password }).then((res) => {
        this.csrf = undefined;
        return res;
      }),
    );
  }

  logout(): PendingResponse {
    return withExpect(
      this.post('/auth/logout').then((res) => {
        this.csrf = undefined;
        return res;
      }),
    );
  }
}
