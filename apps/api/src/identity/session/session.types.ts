import 'express-session';
import type { Actor } from '../../authorization/roles';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    sessionVersion?: number;
    /** Epoch ms of the login that created this session; enforces the absolute lifetime. */
    authenticatedAt?: number;
    /** Set when an anonymous visitor requests a CSRF token so the session (and its id) persists. */
    csrfIssued?: boolean;
  }
}

declare module 'express-serve-static-core' {
  interface Request {
    actor?: Actor;
  }
}
