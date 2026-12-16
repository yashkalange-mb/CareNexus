import { backoffMs } from './outbox.types';

describe('backoffMs', () => {
  it('grows exponentially from 5 s and caps at 15 minutes (without jitter)', () => {
    const mid = () => 0.5; // jitter factor 1.0
    expect(backoffMs(1, mid)).toBe(5_000);
    expect(backoffMs(2, mid)).toBe(10_000);
    expect(backoffMs(4, mid)).toBe(40_000);
    expect(backoffMs(20, mid)).toBe(900_000);
  });

  it('applies ±20% jitter', () => {
    expect(backoffMs(1, () => 0)).toBe(4_000);
    expect(backoffMs(1, () => 1)).toBe(6_000);
  });
});
