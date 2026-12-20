import { createPlanSchema } from './care-plans.schemas';

describe('createPlanSchema period', () => {
  const base = { patientProfileId: '3dfe88da-c80b-4a30-95d8-cbce92e5bcc4', title: 'Synthetic plan' };
  const check = (period: object) => createPlanSchema.validate({ ...base, ...period }).error?.details[0];

  it('accepts no dates, a start only, an end only, or an end on or after the start', () => {
    expect(check({})).toBeUndefined();
    expect(check({ periodStart: '2026-12-20' })).toBeUndefined();
    expect(check({ periodEnd: '2027-01-19' })).toBeUndefined();
    expect(check({ periodStart: '2026-12-20', periodEnd: '2027-01-19' })).toBeUndefined();
    expect(check({ periodStart: '2026-12-20', periodEnd: '2026-12-20' })).toBeUndefined();
  });

  it('rejects an end before the start on the periodEnd path', () => {
    const issue = check({ periodStart: '2026-12-20', periodEnd: '2026-12-01' });
    expect(issue?.path).toEqual(['periodEnd']);
    expect(issue?.message).toBe('"periodEnd" must be on or after "periodStart"');
  });
});
