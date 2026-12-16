import { StatusBadge } from '@/components/common/status-badge';
import { ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { consentService } from '@/services/consent.service';
import { ConsentHistoryTable } from './consent-history';

/** Staff (coordinator / assigned clinician) view of a patient's consent. */
export function PatientConsentTab({ patientId }: { patientId: string }) {
  const consent = useAsyncResource(`consent:patient:${patientId}`, (s) => consentService.forPatient(patientId, s));
  if (consent.loading && !consent.data) return <LoadingState rows={3} />;
  if (consent.error) return <ErrorState error={consent.error} onRetry={() => consent.refresh()} />;
  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Current status</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          {consent.data!.documents.map((d) => (
            <div key={d.documentId} className="flex items-center justify-between gap-2 text-sm">
              <span>
                {d.title}{' '}
                {d.currentVersion ? <span className="text-muted-foreground">· current v{d.currentVersion}</span> : null}
              </span>
              <StatusBadge status={d.status} />
            </div>
          ))}
        </CardContent>
      </Card>
      <ConsentHistoryTable history={consent.data!.history} />
    </div>
  );
}
