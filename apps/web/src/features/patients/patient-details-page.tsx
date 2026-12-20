import { ClipboardCheck, Mail } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useAuth } from '@/app/providers/auth-context';
import { Breadcrumbs } from '@/components/common/page-header';
import { Section } from '@/components/common/section';
import { StatusBadge } from '@/components/common/status-badge';
import { UserAvatar } from '@/components/common/user-avatar';
import { DetailSkeleton, ErrorState } from '@/components/feedback/page-states';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CareTeamPanel } from '@/features/care-team/care-team-panel';
import { TreatmentConsentBanner, useTreatmentConsent } from '@/features/consent/treatment-consent';
import { usePatientDetails } from '@/hooks/use-patients';
import { formatPlainDate } from '@/lib/format';
import type { PatientProfile } from '@/types/patients';
import { DemographicsCard } from './demographics-card';
import { PatientActivity } from './patient-activity';

export interface ExtraTab {
  value: string;
  label: string;
  render: (profile: PatientProfile) => ReactNode;
}

/**
 * Staff workspace for one patient. The header stays the same on every tab so it is always clear which patient is open.
 * Sections the caller may not see are not requested (the API also refuses them). The active tab is kept in the URL.
 */
export function PatientDetailsPage({ basePath, extraTabs = [] }: { basePath: string; extraTabs?: ExtraTab[] }) {
  const { id } = useParams();
  const { activeMembership } = useAuth();
  const [params, setParams] = useSearchParams();
  const patient = usePatientDetails(id);
  const role = activeMembership?.role;
  const consent = useTreatmentConsent(id, role === 'CLINICIAN');

  if (patient.loading && !patient.data) return <DetailSkeleton label="Loading patient" />;
  if (patient.error)
    return (
      <ErrorState
        error={patient.error}
        onRetry={() => patient.refresh()}
        back={{ to: basePath, label: role === 'CLINICIAN' ? 'Back to assigned patients' : 'Back to patients' }}
      />
    );
  const p = patient.data!;
  const tabs = ['overview', ...extraTabs.map((t) => t.value), 'care-team', 'activity'];
  const tab = tabs.includes(params.get('tab') ?? '') ? params.get('tab')! : 'overview';
  const dob = p.demographics?.birthDate;

  return (
    <>
      <Breadcrumbs items={[{ label: role === 'CLINICIAN' ? 'Assigned patients' : 'Patients', to: basePath }, { label: p.displayName }]} className="mb-4" />
      <header className="mb-6 flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <UserAvatar name={p.displayName} size="xl" />
          <div className="min-w-0">
            <h1 className="type-page-title truncate">{p.displayName}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <StatusBadge domain="patient" status={p.status} />
              {p.onboarding && p.onboarding.status !== 'ACTIVE' && (
                <StatusBadge domain="onboarding" status={p.onboarding.status} />
              )}
              {dob && <span className="tabular">Born {formatPlainDate(dob)}</span>}
              <span className="inline-flex min-w-0 items-center gap-1">
                <Mail className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{p.email}</span>
              </span>
            </div>
          </div>
        </div>
        {p.onboarding && role === 'COORDINATOR' && (
          <Button asChild size="sm" variant="outline" className="shrink-0">
            <Link to={`/coordinator/onboarding/${p.onboarding.caseId}`}>
              <ClipboardCheck aria-hidden /> Onboarding case
            </Link>
          </Button>
        )}
      </header>

      {consent.blocked && <TreatmentConsentBanner document={consent.blocked} className="mb-6" />}

      <Tabs
        value={tab}
        onValueChange={(v) =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              if (v === 'overview') next.delete('tab');
              else next.set('tab', v);
              return next;
            },
            { replace: true },
          )
        }
      >
        <TabsList className="mb-5 h-auto max-w-full flex-wrap justify-start" aria-label="Patient record sections">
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
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <DemographicsCard profile={p} />
            <Section title="Record" card>
              <dl className="grid gap-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Patient status</dt>
                  <dd>
                    <StatusBadge domain="patient" status={p.status} size="sm" />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Onboarding</dt>
                  <dd>
                    {p.onboarding ? (
                      <StatusBadge domain="onboarding" status={p.onboarding.status} size="sm" />
                    ) : (
                      <span className="text-subtle-foreground">Not started</span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Clinical record</dt>
                  <dd>
                    <StatusBadge domain="fhirSync" status={p.fhir.status} size="sm" />
                  </dd>
                </div>
              </dl>
            </Section>
          </div>
        </TabsContent>
        {extraTabs.map((t) => (
          <TabsContent key={t.value} value={t.value}>
            {t.render(p)}
          </TabsContent>
        ))}
        <TabsContent value="care-team">
          <CareTeamPanel patientId={p.id} organizationId={p.organizationId} canManage={role === 'COORDINATOR' || role === 'ADMIN'} />
        </TabsContent>
        <TabsContent value="activity">
          <PatientActivity patientId={p.id} />
        </TabsContent>
      </Tabs>
    </>
  );
}
