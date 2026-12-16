import type { ConsentDecision } from './entities/consent-decision.entity';
import type { ConsentDocumentVersion } from './entities/consent-document-version.entity';

export type DocumentConsentStatus = 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN' | 'NOT_DECIDED' | 'RECONSENT_REQUIRED';

/**
 * Status of one document for one patient. An acceptance of an older version still counts unless a later version was
 * published with a material change, in which case the patient must consent again.
 */
export function documentConsentStatus(
  versions: ReadonlyArray<Pick<ConsentDocumentVersion, 'id' | 'version' | 'status' | 'materialChange'>>,
  latestDecision: Pick<ConsentDecision, 'decision' | 'documentVersionId'> | undefined,
): DocumentConsentStatus {
  if (!latestDecision) return 'NOT_DECIDED';
  if (latestDecision.decision !== 'ACCEPTED') return latestDecision.decision;
  const decided = versions.find((v) => v.id === latestDecision.documentVersionId);
  if (!decided) return 'RECONSENT_REQUIRED';
  const materiallyChangedSince = versions.some(
    (v) => v.version > decided.version && v.status !== 'DRAFT' && v.materialChange,
  );
  return materiallyChangedSince ? 'RECONSENT_REQUIRED' : 'ACCEPTED';
}
