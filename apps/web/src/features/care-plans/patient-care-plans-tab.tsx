import { ClipboardList } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { Section } from '@/components/common/section';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { useTreatmentConsent } from '@/features/consent/treatment-consent';
import { usePatientCarePlans } from '@/hooks/use-care-plans';
import type { PatientProfile } from '@/types/patients';
import { CreateCarePlanDialog } from './care-plan-forms';
import { CarePlanCards } from './care-plan-list';

export function PatientCarePlansTab({ profile, linkBase }: { profile: PatientProfile; linkBase: string }) {
  const { activeMembership } = useAuth();
  const navigate = useNavigate();
  const plans = usePatientCarePlans(profile.id);
  const canCreate = activeMembership?.role === 'CLINICIAN' && profile.status === 'ACTIVE';
  // The workspace header shows the consent banner; here it only disables creation early. The API still enforces it.
  const consent = useTreatmentConsent(profile.id, canCreate);
  const blocked = Boolean(consent.blocked);
  return (
    <Section
      title="Care plans"
      description={
        canCreate
          ? blocked
            ? 'New plans can be created again once the patient gives treatment consent.'
            : 'New plans start as drafts and are shared with the patient when you activate them.'
          : profile.status !== 'ACTIVE'
            ? 'Care plans can be created once the patient is active.'
            : undefined
      }
      actions={
        canCreate ? (
          <CreateCarePlanDialog
            patientProfileId={profile.id}
            disabled={blocked}
            onCreated={(p) => navigate(`${linkBase}/${p.id}`)}
          />
        ) : undefined
      }
    >
      {plans.loading && !plans.data ? (
        <LoadingState rows={2} />
      ) : plans.error ? (
        <ErrorState error={plans.error} onRetry={() => plans.refresh()} />
      ) : plans.data!.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No care plans yet"
          description={canCreate && !blocked ? 'Create a draft plan to get started.' : undefined}
        />
      ) : (
        <CarePlanCards plans={plans.data!} linkBase={linkBase} />
      )}
    </Section>
  );
}
