import type { PinoLogger } from 'nestjs-pino';
import type { Repository } from 'typeorm';
import { RequestContext } from '../common/context/request-context';
import { AuditService } from './audit.service';
import type { AuditEvent } from './entities/audit-event.entity';

const logger = { setContext: jest.fn(), error: jest.fn() } as unknown as PinoLogger;

describe('AuditService', () => {
  it('records the event with the request correlation id', async () => {
    const insert = jest.fn();
    const svc = new AuditService({ insert } as unknown as Repository<AuditEvent>, logger);
    await RequestContext.run({ correlationId: 'corr-1' }, () =>
      svc.record({
        action: 'user.status_changed',
        outcome: 'SUCCESS',
        actorUserId: 'a',
        resourceType: 'User',
        resourceId: 'u',
      }),
    );
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'user.status_changed',
        correlationId: 'corr-1',
        resourceId: 'u',
        metadata: {},
      }),
    );
  });

  it.each(['email', 'fullName', 'otpCode', 'token', 'clinicalNote'])(
    'rejects PHI/secret metadata key %s',
    async (key) => {
      const svc = new AuditService({ insert: jest.fn() } as unknown as Repository<AuditEvent>, logger);
      await expect(svc.record({ action: 'x', outcome: 'SUCCESS', metadata: { [key]: 'v' } })).rejects.toThrow(
        /not permitted/,
      );
    },
  );

  it('recordSafely swallows storage errors', async () => {
    const svc = new AuditService(
      { insert: jest.fn().mockRejectedValue(new Error('db down')) } as unknown as Repository<AuditEvent>,
      logger,
    );
    await expect(svc.recordSafely({ action: 'x', outcome: 'DENIED' })).resolves.toBeUndefined();
  });
});
