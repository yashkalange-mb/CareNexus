import { documentConsentStatus } from './consent-status';

const v = (id: string, version: number, status: 'DRAFT' | 'PUBLISHED' | 'RETIRED', materialChange = true) => ({
  id,
  version,
  status,
  materialChange,
});

describe('documentConsentStatus', () => {
  it('is NOT_DECIDED without a decision', () => {
    expect(documentConsentStatus([v('a', 1, 'PUBLISHED')], undefined)).toBe('NOT_DECIDED');
  });
  it('is ACCEPTED for the current version', () => {
    expect(documentConsentStatus([v('a', 1, 'PUBLISHED')], { decision: 'ACCEPTED', documentVersionId: 'a' })).toBe(
      'ACCEPTED',
    );
  });
  it('requires re-consent after a material new version', () => {
    expect(
      documentConsentStatus([v('a', 1, 'RETIRED'), v('b', 2, 'PUBLISHED')], {
        decision: 'ACCEPTED',
        documentVersionId: 'a',
      }),
    ).toBe('RECONSENT_REQUIRED');
  });
  it('keeps acceptance across non-material revisions', () => {
    expect(
      documentConsentStatus([v('a', 1, 'RETIRED'), v('b', 2, 'PUBLISHED', false)], {
        decision: 'ACCEPTED',
        documentVersionId: 'a',
      }),
    ).toBe('ACCEPTED');
  });
  it('ignores unpublished drafts', () => {
    expect(
      documentConsentStatus([v('a', 1, 'PUBLISHED'), v('b', 2, 'DRAFT')], {
        decision: 'ACCEPTED',
        documentVersionId: 'a',
      }),
    ).toBe('ACCEPTED');
  });
  it('reports declines and withdrawals', () => {
    expect(documentConsentStatus([v('a', 1, 'PUBLISHED')], { decision: 'DECLINED', documentVersionId: 'a' })).toBe(
      'DECLINED',
    );
    expect(documentConsentStatus([v('a', 1, 'PUBLISHED')], { decision: 'WITHDRAWN', documentVersionId: 'a' })).toBe(
      'WITHDRAWN',
    );
  });
});
