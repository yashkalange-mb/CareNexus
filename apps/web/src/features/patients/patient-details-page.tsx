import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CareTeamPanel } from '@/features/care-team/care-team-panel';
import { usePatientDetails } from '@/hooks/use-patients';
import type { PatientProfile } from '@/types/patients';
import { DemographicsCard } from './demographics-card';
import { PatientActivity } from './patient-activity';

export interface ExtraTab {
  value: string;
  label: string;
  render: (profile: PatientProfile) => ReactNode;
}

/** Staff view of one patient. Sections the caller may not see are simply not requested (the API also refuses them). */
export function PatientDetailsPage({ basePath, extraTabs = [] }: { basePath: string; extraTabs?: ExtraTab[] }) {
  const { id } = useParams();
  const { activeMembership } = useAuth();
  const patient = usePatientDetails(id);
  const role = activeMembership?.role;

  if (patient.loading && !patient.data) return <LoadingState rows={5} />;
  if (patient.error) return <ErrorState error={patient.error} onRetry={() => patient.refresh()} />;
  const p = patient.data!;

  return (
    <>
      <PageHeader
        title={p.displayName}
        description={p.email}
        breadcrumbs={[{ label: 'Patients', to: basePath }, { label: p.displayName }]}
        actions={
          <>
            <StatusBadge status={p.status} />
            {p.onboarding && role === 'COORDINATOR' && (
              <Button asChild size="sm" variant="outline">
                <Link to={`/coordinator/onboarding/${p.onboarding.caseId}`}>Onboarding case</Link>
              </Button>
            )}
          </>
        }
      />
      <Tabs defaultValue="overview">
        <TabsList className="mb-4 h-auto flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          {extraTabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
          <TabsTrigger value="care-team">Care team</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <DemographicsCard profile={p} />
        </TabsContent>
        {extraTabs.map((t) => (
          <TabsContent key={t.value} value={t.value}>
            {t.render(p)}
          </TabsContent>
        ))}
        <TabsContent value="care-team">
          <CareTeamPanel
            patientId={p.id}
            organizationId={p.organizationId}
            canManage={role === 'COORDINATOR' || role === 'ADMIN'}
          />
        </TabsContent>
        <TabsContent value="activity">
          <PatientActivity patientId={p.id} />
        </TabsContent>
      </Tabs>
    </>
  );
}
