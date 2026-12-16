import { useNavigate } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { usePatientCarePlans } from '@/hooks/use-care-plans';
import type { PatientProfile } from '@/types/patients';
import { CreateCarePlanDialog } from './care-plan-forms';
import { CarePlanCards } from './care-plan-list';

export function PatientCarePlansTab({ profile, linkBase }: { profile: PatientProfile; linkBase: string }) {
  const { activeMembership } = useAuth();
  const navigate = useNavigate();
  const plans = usePatientCarePlans(profile.id);
  const canCreate = activeMembership?.role === 'CLINICIAN' && profile.status === 'ACTIVE';
  return (
    <div className="grid gap-4">
      {canCreate && (
        <div className="flex justify-end">
          <CreateCarePlanDialog patientProfileId={profile.id} onCreated={(p) => navigate(`${linkBase}/${p.id}`)} />
        </div>
      )}
      {plans.loading && !plans.data ? (
        <LoadingState rows={2} />
      ) : plans.error ? (
        <ErrorState error={plans.error} onRetry={() => plans.refresh()} />
      ) : plans.data!.length === 0 ? (
        <EmptyState
          title="No care plans yet"
          description={canCreate ? 'Create a draft plan to get started.' : undefined}
        />
      ) : (
        <CarePlanCards plans={plans.data!} linkBase={linkBase} />
      )}
    </div>
  );
}
