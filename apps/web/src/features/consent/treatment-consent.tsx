import { ShieldOff } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { statusLabel } from '@/lib/status';
import { consentService } from '@/services/consent.service';
import type { ConsentStatus } from '@/types/onboarding';

/**
 * Client-side mirror of the server's `clinical.write` consent rule (apps/api consent-policy): clinician writes need
 * the patient's current TREATMENT consent; when the organization publishes no TREATMENT document the rule does not
 * apply. This only drives early, explanatory UI — the API still enforces the rule and returns 409 CONSENT_REQUIRED.
 */
export function treatmentConsentBlock(documents: ConsentStatus[] | undefined): ConsentStatus | null {
  const treatment = documents?.find((d) => d.type === 'TREATMENT' && d.currentVersionId);
  if (!treatment || treatment.status === 'ACCEPTED') return null;
  return treatment;
}

/** Loads the patient's consent status for staff views. `blocked` is null while loading or if the lookup failed. */
export function useTreatmentConsent(patientId: string | undefined, enabled = true) {
  const consent = useAsyncResource(
    `consent:patient:${patientId}`,
    (s) => consentService.forPatient(patientId!, s),
    { enabled: Boolean(patientId) && enabled },
  );
  return {
    loading: consent.loading,
    blocked: consent.data ? treatmentConsentBlock(consent.data.documents) : null,
    refresh: consent.refresh,
  };
}

const REASON: Record<ConsentStatus['status'], string> = {
  ACCEPTED: '',
  WITHDRAWN: 'The patient has withdrawn their treatment consent.',
  DECLINED: 'The patient declined the treatment consent.',
  NOT_DECIDED: "The patient hasn't decided on the current treatment consent yet.",
  RECONSENT_REQUIRED: 'The treatment consent changed and the patient has not accepted the new version yet.',
};

/** Persistent banner shown wherever a clinician could otherwise attempt a consent-gated change. */
export function TreatmentConsentBanner({ document, className }: { document: ConsentStatus; className?: string }) {
  return (
    <Alert variant="warning" className={className}>
      <ShieldOff aria-hidden />
      <AlertTitle>Clinical changes are paused · Treatment consent {statusLabel('consent', document.status).toLowerCase()}</AlertTitle>
      <AlertDescription>
        {REASON[document.status]} You can still view this patient's records, but creating or changing care plans, goals
        and tasks is unavailable until consent is given again.
      </AlertDescription>
    </Alert>
  );
}
