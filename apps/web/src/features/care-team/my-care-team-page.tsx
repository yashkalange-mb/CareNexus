import { Stethoscope } from 'lucide-react';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/page-states';
import { Card, CardContent } from '@/components/ui/card';
import { useCareTeam, useMyPatientProfile } from '@/hooks/use-patients';
import { formatDate } from '@/lib/format';
import { RESPONSIBILITY_LABEL } from '@/lib/labels';

export function MyCareTeamPage() {
  const profile = useMyPatientProfile();
  const team = useCareTeam(profile.data?.id);
  const loading = profile.loading || (Boolean(profile.data) && team.loading && !team.data);
  const error = profile.error ?? team.error;
  return (
    <>
      <PageHeader title="My care team" description="The people coordinating your care." />
      {loading ? (
        <LoadingState rows={2} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => (profile.error ? profile.refresh() : team.refresh())} />
      ) : !team.data || team.data.active.length === 0 ? (
        <EmptyState title="No care team assigned yet" description="Your care coordinator will assign your team." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {team.data.active.map((m) => (
            <Card key={m.assignmentId}>
              <CardContent className="flex items-start gap-3 pt-6">
                <span
                  className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground"
                  aria-hidden
                >
                  <Stethoscope className="size-5" />
                </span>
                <div>
                  <p className="font-medium">{m.fullName}</p>
                  <p className="text-sm text-muted-foreground">{RESPONSIBILITY_LABEL[m.responsibility]}</p>
                  <p className="text-xs text-muted-foreground">Since {formatDate(m.startedAt)}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
