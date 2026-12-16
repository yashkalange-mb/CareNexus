import { CloudOff } from 'lucide-react';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { healthService } from '@/services/health.service';

/**
 * Makes integration-disabled / degraded mode impossible to miss: clinical (FHIR-backed) features are unavailable
 * rather than silently simulated.
 */
export function IntegrationBanner() {
  const { data } = useAsyncResource('readiness', (signal) => healthService.readiness(signal));
  const fhir = data?.checks.fhir;
  if (!fhir || fhir === 'ok') return null;
  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-warning/30 bg-warning/10 px-4 py-2 text-sm text-foreground sm:px-6"
    >
      <CloudOff className="size-4 shrink-0" aria-hidden />
      {fhir === 'disabled'
        ? 'Integration-disabled mode: the Medplum FHIR integration is not configured. Care plans, goals and tasks are unavailable; nothing is simulated.'
        : 'The clinical data service (Medplum) is currently degraded. Some clinical information may be unavailable.'}
    </div>
  );
}
