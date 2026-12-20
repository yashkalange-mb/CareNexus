import { CloudOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { healthService } from '@/services/health.service';

/**
 * Makes integration-disabled / degraded mode impossible to miss: clinical (FHIR-backed) features are unavailable
 * rather than silently simulated. Infrastructure details are not exposed to ordinary users.
 */
export function IntegrationBanner() {
  const readiness = useAsyncResource('readiness', (signal) => healthService.readiness(signal));
  const fhir = readiness.data?.checks.fhir;
  if (!fhir || fhir === 'ok') return null;
  return (
    <div
      role="status"
      className="flex items-start gap-3 border-b border-warning-border bg-warning-soft px-4 py-2.5 text-sm sm:items-center sm:px-6"
    >
      <CloudOff className="mt-0.5 size-4 shrink-0 text-warning sm:mt-0" aria-hidden />
      <p className="flex-1">
        {fhir === 'disabled' ? (
          <>
            <span className="font-medium">Integration-disabled mode.</span> The Medplum FHIR integration is not
            configured. Care plans, goals and tasks are unavailable; nothing is simulated.
          </>
        ) : (
          <>
            <span className="font-medium">Clinical records are temporarily unavailable.</span> The clinical data service
            (Medplum) is degraded. Other work in CareNexus is not affected.
          </>
        )}
      </p>
      {fhir !== 'disabled' && (
        <Button variant="ghost" size="xs" onClick={() => readiness.refresh(true)} className="shrink-0">
          <RefreshCw aria-hidden /> Check again
        </Button>
      )}
    </div>
  );
}
