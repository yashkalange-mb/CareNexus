import { CheckCircle2, Circle, CloudOff, MessageSquareWarning, ShieldCheck, ShieldX, UserCheck, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { DescriptionList } from '@/components/common/description-list';
import { PageHeader } from '@/components/common/page-header';
import { Section } from '@/components/common/section';
import { StatusBadge } from '@/components/common/status-badge';
import { Timeline, type TimelineItem } from '@/components/common/timeline';
import { UserAvatar } from '@/components/common/user-avatar';
import { DetailSkeleton, ErrorState } from '@/components/feedback/page-states';
import { ConfirmDialog } from '@/components/forms/confirm-dialog';
import { ReasonDialog } from '@/components/forms/reason-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useOnboardingCase } from '@/hooks/use-onboarding';
import { notifyError } from '@/lib/errors';
import { formatDateTime, formatPlainDate, formatRelative } from '@/lib/format';
import { COMMUNICATION_LABEL, errorClassLabel, GENDER_LABEL, LANGUAGE_LABEL } from '@/lib/labels';
import { statusLabel } from '@/lib/status';
import { cn } from '@/lib/utils';
import { onboardingService } from '@/services/onboarding.service';
import type { OnboardingCase, OnboardingStatus } from '@/types/onboarding';

const TERMINAL = new Set<OnboardingStatus>(['ACTIVE', 'REJECTED', 'CANCELLED']);
const PAST_EMAIL = new Set<OnboardingStatus>([
  'EMAIL_VERIFIED',
  'INFORMATION_PENDING',
  'IDENTITY_REVIEW_PENDING',
  'CONSENT_PENDING',
  'READY_FOR_ACTIVATION',
  'ACTIVE',
]);

interface Requirement {
  label: string;
  done: boolean;
  detail?: string;
}

/** Activation prerequisites, derived only from data the case already carries. The server decides activation. */
export function activationRequirements(c: OnboardingCase): Requirement[] {
  const reached = new Set<OnboardingStatus>([c.status, ...c.transitions.map((t) => t.to)]);
  const latestReview = c.identityReviews.at(-1);
  const required = c.consents.filter((s) => s.requiredForOnboarding);
  const acceptedRequired = required.filter((s) => s.status === 'ACCEPTED').length;
  return [
    { label: 'Email verified', done: [...reached].some((s) => PAST_EMAIL.has(s)) },
    {
      label: 'Information submitted',
      done: c.submittedAt !== null,
      detail: c.submittedAt ? formatDateTime(c.submittedAt) : undefined,
    },
    {
      label: 'Identity review approved',
      done: latestReview?.decision === 'APPROVED',
      detail: latestReview ? `${statusLabel('identityReview', latestReview.decision)} ${formatRelative(latestReview.at)}` : undefined,
    },
    {
      label: 'Required consent accepted',
      done: acceptedRequired === required.length,
      detail: required.length === 0 ? 'No required documents' : `${acceptedRequired} of ${required.length} accepted`,
    },
  ];
}

function Checklist({ items }: { items: Requirement[] }) {
  return (
    <ul className="grid gap-3">
      {items.map((r) => (
        <li key={r.label} className="flex gap-2.5 text-sm">
          {r.done ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          ) : (
            <Circle className="mt-0.5 size-4 shrink-0 text-border-strong" aria-hidden />
          )}
          <span>
            <span className={cn(r.done ? 'text-foreground' : 'text-muted-foreground')}>{r.label}</span>
            <span className="sr-only">{r.done ? ': complete' : ': not yet complete'}</span>
            {r.detail && <span className="block text-xs text-muted-foreground">{r.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

const ACTOR: Record<OnboardingCase['transitions'][number]['actorKind'], string> = {
  PATIENT: 'Patient',
  STAFF: 'Staff',
  SYSTEM: 'System',
};

function historyItems(c: OnboardingCase): TimelineItem[] {
  return [...c.transitions].reverse().map((t, i) => ({
    id: `${t.at}-${i}`,
    tone: t.to === 'ACTIVE' ? 'success' : t.to === 'REJECTED' || t.to === 'CANCELLED' ? 'danger' : t.to === 'READY_FOR_ACTIVATION' ? 'primary' : 'neutral',
    icon: t.to === 'ACTIVE' ? <CheckCircle2 /> : t.to === 'REJECTED' || t.to === 'CANCELLED' ? <XCircle /> : undefined,
    title: statusLabel('onboarding', t.to),
    meta: (
      <>
        {ACTOR[t.actorKind]} ·{' '}
        <time dateTime={t.at} title={formatDateTime(t.at)}>
          {formatRelative(t.at)}
        </time>
      </>
    ),
    body: t.reason ?? undefined,
  }));
}

export function OnboardingCasePage({ basePath = '/coordinator', readOnly = false }: { basePath?: string; readOnly?: boolean }) {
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
      notifyError(e);
      kase.refresh(true);
    }
  };

  if (kase.loading && !kase.data) return <DetailSkeleton label="Loading onboarding case" />;
  if (kase.error)
    return (
      <ErrorState
        error={kase.error}
        onRetry={() => kase.refresh()}
        back={{ to: '/coordinator/onboarding', label: 'Back to onboarding queue' }}
      />
    );
  const c = kase.data!;
  const d = c.draft;
  const requirements = activationRequirements(c);
  const inReview = c.status === 'IDENTITY_REVIEW_PENDING';
  const ready = c.status === 'READY_FOR_ACTIVATION';

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Onboarding queue', to: `${basePath}/onboarding` }, { label: c.patientName }]}
        title={
          <span className="flex items-center gap-3">
            <UserAvatar name={c.patientName} size="lg" />
            <span className="min-w-0 truncate">{c.patientName}</span>
          </span>
        }
        meta={
          <>
            <StatusBadge domain="onboarding" status={c.status} />
            <span className="text-sm text-muted-foreground">{c.email}</span>
            {c.submittedAt && <span className="text-sm text-muted-foreground">· Submitted {formatRelative(c.submittedAt)}</span>}
          </>
        }
      />

      {c.fhirSync && c.fhirSync.status !== 'SYNCED' && (
        <Alert variant={c.fhirSync.status === 'FAILED' ? 'warning' : 'info'} className="mb-6">
          <CloudOff aria-hidden />
          <AlertTitle>Clinical record {c.fhirSync.status === 'FAILED' ? 'not created yet' : 'being created'}</AlertTitle>
          <AlertDescription>
            {c.fhirSync.status === 'FAILED'
              ? `${errorClassLabel(c.fhirSync.errorClass)}. An administrator can retry it from System health.`
              : 'The patient’s FHIR record will be created shortly. No action is needed.'}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid min-w-0 gap-6">
          <Section title="Submitted information" description="As entered by the patient during onboarding." card>
            {d ? (
              <DescriptionList
                items={[
                  { label: 'Name', value: [d.givenName, d.familyName].filter(Boolean).join(' ') },
                  { label: 'Date of birth', value: d.birthDate ? formatPlainDate(d.birthDate) : undefined },
                  {
                    label: 'Administrative gender',
                    value: d.administrativeGender ? GENDER_LABEL[d.administrativeGender] : undefined,
                  },
                  { label: 'Email', value: c.email },
                  { label: 'Mobile phone', value: d.phone },
                  {
                    label: 'Preferred language',
                    value: d.preferredLanguage ? (LANGUAGE_LABEL[d.preferredLanguage] ?? d.preferredLanguage) : undefined,
                  },
                  {
                    label: 'Contact preference',
                    value: d.communicationPreference ? COMMUNICATION_LABEL[d.communicationPreference] : undefined,
                  },
                ]}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                {c.status === 'ACTIVE'
                  ? 'Demographics are held in the patient’s clinical record after activation and are not duplicated here.'
                  : 'The patient hasn’t submitted their details yet.'}
              </p>
            )}
            {c.correctionsRequestedReason && (
              <Alert variant="warning" className="mt-5">
                <MessageSquareWarning aria-hidden />
                <AlertTitle>Corrections requested</AlertTitle>
                <AlertDescription>{c.correctionsRequestedReason}</AlertDescription>
              </Alert>
            )}
            {c.closedReason && (
              <Alert variant="destructive" className="mt-5">
                <XCircle aria-hidden />
                <AlertTitle>Case closed</AlertTitle>
                <AlertDescription>{c.closedReason}</AlertDescription>
              </Alert>
            )}
          </Section>

          <Section title="Consent" card>
            {c.consents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No consent documents are configured.</p>
            ) : (
              <ul className="-mx-5 -mb-5 divide-y border-t">
                {c.consents.map((s) => (
                  <li key={s.documentId} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium">{s.title}</span>
                      <span className="text-xs text-muted-foreground"> · {s.requiredForOnboarding ? 'Required' : 'Optional'}</span>
                    </span>
                    <StatusBadge domain="consent" status={s.status} size="sm" />
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="History" card>
            {c.transitions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No status changes yet.</p>
            ) : (
              <Timeline items={historyItems(c)} />
            )}
          </Section>
        </div>

        <aside className="grid gap-6 lg:sticky lg:top-20">
          {canReview && inReview && (
            <Section title="Identity review" description="Check the submitted details against your organization’s procedure." card>
              <div className="grid gap-2">
                <ReasonDialog
                  trigger={
                    <Button className="w-full justify-start">
                      <ShieldCheck aria-hidden /> Approve review
                    </Button>
                  }
                  title="Approve identity review"
                  description="Confirm you have checked the submitted details against your organization's identity-review procedure. Email verification alone does not establish identity."
                  confirmLabel="Approve"
                  optional
                  onConfirm={(note) => run(() => onboardingService.approve(c.id, note || undefined), 'Identity review approved')}
                />
                <ReasonDialog
                  trigger={
                    <Button variant="outline" className="w-full justify-start">
                      <MessageSquareWarning aria-hidden /> Request corrections
                    </Button>
                  }
                  title="Request corrections"
                  description="The patient will see this reason and can update their information, then submit again."
                  confirmLabel="Request corrections"
                  hint="Be specific so the patient knows exactly what to change."
                  onConfirm={(reason) => run(() => onboardingService.requestCorrections(c.id, reason), 'Corrections requested')}
                />
                <div className="mt-2 border-t pt-3">
                  <ReasonDialog
                    trigger={
                      <Button variant="ghost-danger" className="w-full justify-start">
                        <ShieldX aria-hidden /> Reject
                      </Button>
                    }
                    title="Reject identity review"
                    description="Rejection closes this onboarding case and the patient cannot continue. This cannot be undone."
                    confirmLabel="Reject"
                    destructive
                    onConfirm={(reason) => run(() => onboardingService.reject(c.id, reason), 'Identity review rejected')}
                  />
                </div>
              </div>
            </Section>
          )}

          <Section
            title="Activation readiness"
            description={ready ? 'Every prerequisite is met.' : c.status === 'ACTIVE' ? `Activated ${formatRelative(c.activatedAt)}.` : undefined}
            card
          >
            <Checklist items={requirements} />
            {canActivate && ready && (
              <ConfirmDialog
                trigger={
                  <Button className="mt-5 w-full">
                    <UserCheck aria-hidden /> Activate patient
                  </Button>
                }
                title={`Activate ${c.patientName}?`}
                description="The patient gets full access to their portal, and clinicians can be assigned and create care plans."
                confirmLabel="Activate patient"
                onConfirm={() => run(() => onboardingService.activate(c.id), 'Patient activated')}
              />
            )}
          </Section>

          {canActivate && !TERMINAL.has(c.status) && (
            <CloseCase>
              <ReasonDialog
                trigger={
                  <Button variant="ghost-danger" size="sm">
                    Cancel onboarding
                  </Button>
                }
                title="Cancel onboarding"
                description="Cancelling closes the case and revokes outstanding invitations. This cannot be undone."
                confirmLabel="Cancel case"
                destructive
                onConfirm={(reason) => run(() => onboardingService.cancel(c.id, reason), 'Onboarding cancelled')}
              />
            </CloseCase>
          )}
        </aside>
      </div>
    </>
  );
}

function CloseCase({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3">
      <p className="text-xs text-muted-foreground">No longer needed?</p>
      {children}
    </div>
  );
}
