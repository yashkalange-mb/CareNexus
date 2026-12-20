import { UsersRound } from 'lucide-react';
import { PageHeader } from '@/components/common/page-header';
import { UserAvatar } from '@/components/common/user-avatar';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { useCareTeam, useMyPatientProfile } from '@/hooks/use-patients';
import { formatDate } from '@/lib/format';
import { RESPONSIBILITY_LABEL } from '@/lib/labels';
import type { CareTeamMember } from '@/types/patients';

const ROLE_HELP: Record<CareTeamMember['responsibility'], string> = {
  PRIMARY_CLINICIAN: 'Leads your clinical care and your care plans.',
  CLINICIAN: 'Supports your clinical care.',
  CARE_COORDINATOR: 'Helps organize your care and onboarding.',
};

/** The patient's current care team. Shows names and roles only — no private staff contact details. */
export function MyCareTeamPage() {
  const profile = useMyPatientProfile();
  const team = useCareTeam(profile.data?.id);
  const loading = profile.loading || (Boolean(profile.data) && team.loading && !team.data);
  const error = profile.error ?? team.error;
  const members = [...(team.data?.active ?? [])].sort(
    (a, b) => Number(b.responsibility === 'PRIMARY_CLINICIAN') - Number(a.responsibility === 'PRIMARY_CLINICIAN'),
  );
  return (
    <>
      <PageHeader title="My care team" description="The people looking after your care at your care organization." />
      {loading ? (
        <LoadingState rows={2} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => (profile.error ? profile.refresh() : team.refresh())} />
      ) : members.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="No care team assigned yet"
          description="Your care coordinator will assign a clinician to you. They'll appear here once assigned."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {members.map((m) => (
            <li key={m.assignmentId} className="flex gap-4 rounded-xl border bg-card p-5 shadow-xs">
              <UserAvatar name={m.fullName} size="lg" />
              <div className="min-w-0">
                <p className="font-medium">{m.fullName}</p>
                <p className="text-sm font-medium text-primary">{RESPONSIBILITY_LABEL[m.responsibility]}</p>
                <p className="mt-1.5 text-sm text-muted-foreground">{ROLE_HELP[m.responsibility]}</p>
                <p className="mt-2 text-xs text-subtle-foreground">On your team since {formatDate(m.startedAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
