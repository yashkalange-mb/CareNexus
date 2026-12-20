import { StatusBadge } from '@/components/common/status-badge';
import { Section } from '@/components/common/section';
import { ErrorState, LoadingState } from '@/components/feedback/page-states';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { formatDate } from '@/lib/format';
import { CONSENT_TYPE_LABEL } from '@/lib/labels';
import { consentService } from '@/services/consent.service';
import { ConsentHistoryTable } from './consent-history';
import { TreatmentConsentBanner, treatmentConsentBlock } from './treatment-consent';

/** Staff (coordinator / assigned clinician) view of a patient's consent: current status per document and history. */
export function PatientConsentTab({ patientId }: { patientId: string }) {
  const consent = useAsyncResource(`consent:patient:${patientId}`, (s) => consentService.forPatient(patientId, s));
  if (consent.loading && !consent.data) return <LoadingState rows={3} />;
  if (consent.error) return <ErrorState error={consent.error} onRetry={() => consent.refresh()} />;
  const { documents, history } = consent.data!;
  const blocked = treatmentConsentBlock(documents);
  return (
    <div className="grid gap-6">
      {blocked && <TreatmentConsentBanner document={blocked} />}
      <Section title="Current status" card>
        {documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">The organization has not published any consent documents.</p>
        ) : (
          <ul className="-mx-5 divide-y">
            {documents.map((d) => (
              <li key={d.documentId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{d.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {CONSENT_TYPE_LABEL[d.type] ?? d.type} · {d.requiredForOnboarding ? 'Required' : 'Optional'}
                    {d.currentVersion ? ` · current version ${d.currentVersion}` : ''}
                    {d.decidedAt ? ` · decided ${formatDate(d.decidedAt)}` : ''}
                    {d.decidedVersion && d.currentVersion && d.decidedVersion !== d.currentVersion
                      ? ` (on version ${d.decidedVersion})`
                      : ''}
                  </p>
                </div>
                <StatusBadge domain="consent" status={d.status} />
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Decision history">
        <ConsentHistoryTable history={history} />
      </Section>
    </div>
  );
}
