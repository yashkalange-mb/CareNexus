import type { AppConfigService } from '../../config/app-config.service';
import { SecretTokenService } from './secret-token.service';
import { PasswordHasher } from './password-hasher.service';

const config = { get: () => 'x'.repeat(48) } as unknown as AppConfigService;

describe('SecretTokenService', () => {
  const svc = new SecretTokenService(config);

  it('generates 6-digit numeric OTPs', () => {
    for (let i = 0; i < 200; i++) expect(svc.generateOtp()).toMatch(/^\d{6}$/);
  });

  it('generates 256-bit url-safe tokens that differ', () => {
    const a = svc.generateToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(svc.generateToken()).not.toBe(a);
  });

  it('stores only a keyed hash that is bound to its context', () => {
    const hash = svc.hash('123456', 'challenge-1');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain('123456');
    expect(svc.matches('123456', 'challenge-1', hash)).toBe(true);
    expect(svc.matches('123456', 'challenge-2', hash)).toBe(false);
    expect(svc.matches('654321', 'challenge-1', hash)).toBe(false);
  });
});

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher();

  it('hashes with argon2id and verifies', async () => {
    const hash = await hasher.hash('correct horse battery 9');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(hasher.verify(hash, 'correct horse battery 9')).resolves.toBe(true);
    await expect(hasher.verify(hash, 'wrong password 1')).resolves.toBe(false);
  });

  it('treats malformed hashes as non-matching', async () => {
    await expect(hasher.verify('not-a-hash', 'whatever')).resolves.toBe(false);
  });
});
