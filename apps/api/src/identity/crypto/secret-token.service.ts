import { Injectable } from '@nestjs/common';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { AppConfigService } from '../../config/app-config.service';

/**
 * One-time secrets (OTP codes, reset and invitation tokens). Plaintext values only ever leave the process in an
 * email; the database stores a keyed HMAC so a database leak alone does not allow brute-forcing 6-digit codes.
 */
@Injectable()
export class SecretTokenService {
  constructor(private readonly config: AppConfigService) {}

  /** 6-digit numeric code from a CSPRNG. */
  generateOtp(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  /** 256-bit URL-safe token. */
  generateToken(): string {
    return randomBytes(32).toString('base64url');
  }

  hash(value: string, context: string): string {
    return createHmac('sha256', this.config.get('TOKEN_HMAC_SECRET')).update(`${context}:${value}`).digest('hex');
  }

  matches(value: string, context: string, expectedHash: string): boolean {
    const actual = Buffer.from(this.hash(value, context), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }
}
