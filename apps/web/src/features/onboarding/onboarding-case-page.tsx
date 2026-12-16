import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { ErrorState, LoadingState } from '@/components/feedback/page-states';
import { ReasonDialog } from '@/components/forms/reason-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useOnboardingCase } from '@/hooks/use-onboarding';
import { formatDateTime, formatPlainDate } from '@/lib/format';
import { errorMessage } from '@/services/api-error';
import { onboardingService } from '@/services/onboarding.service';
import type { OnboardingCase } from '@/types/onboarding';

const TERMINAL = new Set(['ACTIVE', 'REJECTED', 'CANCELLED']);

export function OnboardingCasePage({
  basePath = '/coordinator',
  readOnly = false,
}: {
  basePath?: string;
  readOnly?: boolean;
}) {
  const { id } = useParams();
  const { activeMembership } = useAuth();
  const kase = useOnboardingCase(id);
  const canReview = !readOnly && activeMembership?.role === 'COORDINATOR';
  const canActivate = !readOnly && (activeMembership?.role === 'COORDINATOR' || activeMembership?.role === 'ADMIN');

  const run = async (action: () => Promise<OnboardingCase>, success: string) => {
    try {
      const updated = await action();
      kase.setData(() => updated);
      toast.success(success);
    } catch (e) {
      toast.error(errorMessage(e));
      kase.refresh(true);
    }
  };

  if (kase.loading && !kase.data) return <LoadingState rows={5} />;
  if (kase.error) return <ErrorState error={kase.error} onRetry={() => kase.refresh()} />;
  const c = kase.data!;
  const d = c.draft;

  return (
    <>
      <PageHeader
        title={c.patientName}
        description={c.email}
        breadcrumbs={[{ label: 'Onboarding', to: `${basePath}/onboarding` }, { label: c.patientName }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={c.status} className="text-sm" />
            {canReview && c.status === 'IDENTITY_REVIEW_PENDING' && (
              <>
                <ReasonDialog
                  trigger={<Button>Approve review</Button>}
                  title="Approve identity review"
                  description="Confirm you have checked the submitted details against your organization's identity-review procedure. Email verification alone does not establish identity."
                  confirmLabel="Approve"
                  optional
                  onConfirm={(note) => run(() => onboardingService.approve(c.id, note || undefined), 'Review approved')}
                />
                <ReasonDialog
                  trigger={<Button variant="outline">Request corrections</Button>}
                  title="Request corrections"
                  description="The patient will see this reason and can update their information."
                  confirmLabel="Request corrections"
                  onConfirm={(reason) =>
                    run(() => onboardingService.requestCorrections(c.id, reason), 'Corrections requested')
                  }
                />
                <ReasonDialog
                  trigger={
                    <Button variant="outline" className="text-destructive">
                      Reject
                    </Button>
                  }
                  title="Reject identity review"
                  description="Rejection closes this onboarding case. This cannot be undone."
                  confirmLabel="Reject"
                  destructive
                  onConfirm={(reason) => run(() => onboardingService.reject(c.id, reason), 'Review rejected')}
                />
              </>
            )}
            {canActivate && c.status === 'READY_FOR_ACTIVATION' && (
              <Button onClick={() => run(() => onboardingService.activate(c.id), 'Patient activated')}>
                Activate patient
              </Button>
            )}
            {canActivate && !TERMINAL.has(c.status) && (
              <ReasonDialog
                trigger={<Button variant="ghost">Cancel case</Button>}
                title="Cancel onboarding"
                description="Cancelling closes the case and revokes outstanding invitations."
                confirmLabel="Cancel case"
                destructive
                onConfirm={(reason) => run(() => onboardingService.cancel(c.id, reason), 'Onboarding cancelled')}
              />
            )}
          </div>
        }
      />

      {c.fhirSync && c.fhirSync.status !== 'SYNCED' && (
        <Alert className="mb-6">
          <AlertTriangle aria-hidden />
          <AlertTitle>FHIR Patient record {c.fhirSync.status === 'FAILED' ? 'not created' : 'pending'}</AlertTitle>
          <AlertDescription>
            {c.fhirSync.status === 'FAILED'
              ? `Creation failed (${c.fhirSync.errorClass}). An administrator can retry it from System health.`
              : 'The interoperable record will be created shortly.'}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Submitted information</CardTitle>
          </CardHeader>
          <CardContent>
            {d ? (
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <Field label="Name" value={[d.givenName, d.familyName].filter(Boolean).join(' ')} />
                <Field label="Date of birth" value={d.birthDate ? formatPlainDate(d.birthDate) : undefined} />
                <Field label="Administrative gender" value={d.administrativeGender} />
                <Field label="Mobile phone" value={d.phone} />
                <Field label="Preferred language" value={d.preferredLanguage} />
                <Field label="Contact preference" value={d.communicationPreference} />
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                Demographics are held in the patient's FHIR record after activation and are not duplicated here.
              </p>
            )}
            {c.correctionsRequestedReason && (
              <p className="mt-4 rounded-md bg-warning/10 p-3 text-sm">
                Corrections requested: {c.correctionsRequestedReason}
              </p>
            )}
            {c.closedReason && <p className="mt-4 rounded-md bg-muted p-3 text-sm">Closed: {c.closedReason}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Consent</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {c.consents.length === 0 && (
              <p className="text-sm text-muted-foreground">No consent documents configured.</p>
            )}
            {c.consents.map((s) => (
              <div key={s.documentId} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {s.title}
                  {s.requiredForOnboarding && <span className="text-xs text-muted-foreground"> · required</span>}
                </span>
                <StatusBadge status={s.status} />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>History</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-3">
              {[...c.transitions].reverse().map((t, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="mt-0.5 text-muted-foreground" aria-hidden>
                    {t.to === 'ACTIVE' ? (
                      <CheckCircle2 className="size-4 text-success" />
                    ) : t.to === 'REJECTED' || t.to === 'CANCELLED' ? (
                      <XCircle className="size-4 text-destructive" />
                    ) : (
                      <Clock className="size-4" />
                    )}
                  </span>
                  <div>
                    <p>
                      <StatusBadge status={t.to} />{' '}
                      <span className="text-muted-foreground">
                        by {t.actorKind.toLowerCase()} · {formatDateTime(t.at)}
                      </span>
                    </p>
                    {t.reason && <p className="mt-1 text-muted-foreground">{t.reason}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Field({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value || '—'}</dd>
    </div>
  );
}
