import { CheckCircle2, CircleUserRound, Clock, Hourglass, MessageSquareWarning, ShieldCheck, UsersRound, XCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { DescriptionList } from '@/components/common/description-list';
import { PageHeader } from '@/components/common/page-header';
import { Section } from '@/components/common/section';
import { Stepper } from '@/components/common/stepper';
import { ErrorState, LoadingState } from '@/components/feedback/page-states';
import { FormError } from '@/components/feedback/form-error';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConsentDocumentCard } from '@/features/consent/consent-document-card';
import { useConsentDocuments, useMyOnboarding } from '@/hooks/use-onboarding';
import { notifyError } from '@/lib/errors';
import { firstName, formatPlainDate } from '@/lib/format';
import { COMMUNICATION_LABEL, GENDER_LABEL, LANGUAGE_LABEL } from '@/lib/labels';
import { errorMessage } from '@/services/api-error';
import { consentService } from '@/services/consent.service';
import { onboardingService } from '@/services/onboarding.service';
import type { OnboardingCase, OnboardingDraft } from '@/types/onboarding';
import { ContactForm, PersonalInfoForm } from './onboarding-forms';
import { INFO_PARTS, nextActor, ONBOARDING_STAGES, stageOf, type InfoPart } from './onboarding-progress';

/**
 * Guided onboarding for patients. The stage always comes from the server's state machine; the only local state is
 * which part of "Personal information" the patient is editing. Drafts are saved on the server after each part.
 */
export function PatientOnboardingPage() {
  const { activeMembership, user } = useAuth();
  const onboarding = useMyOnboarding();
  const [part, setPart] = useState<InfoPart>('about');
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string>();

  if (onboarding.loading && !onboarding.data) return <LoadingState rows={4} label="Loading onboarding" />;
  if (onboarding.error) return <ErrorState error={onboarding.error} onRetry={() => onboarding.refresh()} />;
  const kase = onboarding.data!;
  const { index, stopped } = stageOf(kase);
  const editable = kase.status === 'INFORMATION_PENDING';
  const stage = ONBOARDING_STAGES[index];
  const partIndex = INFO_PARTS.findIndex((p) => p.key === part);
  const org = activeMembership?.organizationName ?? 'your care organization';

  const save = async (patch: OnboardingDraft, next: InfoPart) => {
    setSaving(true);
    setServerError(undefined);
    try {
      const updated = await onboardingService.saveDraft(patch);
      onboarding.setData(() => updated);
      setPart(next);
    } catch (e) {
      setServerError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    setSaving(true);
    setServerError(undefined);
    try {
      const updated = await onboardingService.submit();
      onboarding.setData(() => updated);
      setPart('about');
      toast.success('Submitted for review', { description: 'Your care team will review your details.' });
    } catch (e) {
      setServerError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const name = firstName(user?.fullName);

  return (
    <>
      <PageHeader
        eyebrow={org}
        title={name ? `Welcome, ${name}` : 'Welcome to CareNexus'}
        description={
          stopped
            ? 'Your registration is no longer in progress.'
            : `A few steps to set up your patient account with ${org}. You can leave and come back at any time.`
        }
      />
      <div className="rounded-xl border bg-card p-5 shadow-xs sm:p-6">
        <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
          <span className="font-medium text-foreground">
            Step {index + 1} of {ONBOARDING_STAGES.length}: {stage.label}
          </span>
          {editable && (
            <span className="tabular">
              {' '}
              · Part {partIndex + 1} of {INFO_PARTS.length}: {INFO_PARTS[partIndex].label}
            </span>
          )}
        </p>
        <Stepper steps={ONBOARDING_STAGES} currentIndex={index} blocked={stopped} label="Onboarding progress" />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid min-w-0 gap-4">
          <FormError message={serverError} />
          {kase.correctionsRequestedReason && editable && (
            <Alert variant="warning">
              <MessageSquareWarning aria-hidden />
              <AlertTitle>Your care team asked for corrections</AlertTitle>
              <AlertDescription>{kase.correctionsRequestedReason}</AlertDescription>
            </Alert>
          )}

          {editable && part === 'about' && (
            <StepPanel title="About you" description="We only ask for what your care team needs to identify you.">
              <PersonalInfoForm draft={kase.draft} saving={saving} onSave={(p) => save(p, 'contact')} />
            </StepPanel>
          )}
          {editable && part === 'contact' && (
            <StepPanel title="Contact & preferences" description="How your care team can reach you.">
              <ContactForm draft={kase.draft} saving={saving} onBack={() => setPart('about')} onSave={(p) => save(p, 'review')} />
            </StepPanel>
          )}
          {editable && part === 'review' && <ReviewStep kase={kase} saving={saving} onEdit={setPart} onSubmit={submit} />}

          {(kase.status === 'INVITED' || kase.status === 'EMAIL_PENDING') && (
            <StatusPanel icon={<Clock />} tone="info" title="Verify your email to continue">
              Enter the 6-digit code we emailed you.{' '}
              <Link to="/verify-email" className="font-medium text-primary underline-offset-4 hover:underline">
                Verify your email
              </Link>
            </StatusPanel>
          )}
          {kase.status === 'EMAIL_VERIFIED' && (
            <StatusPanel icon={<CheckCircle2 />} tone="success" title="Your email is verified">
              We're preparing the next step.{' '}
              <Button variant="link" className="h-auto p-0" onClick={() => onboarding.refresh(true)}>
                Check again
              </Button>
            </StatusPanel>
          )}
          {kase.status === 'IDENTITY_REVIEW_PENDING' && (
            <StatusPanel icon={<Hourglass />} tone="info" title="Your information is being reviewed">
              A member of your care team will check your details. This is a staff review; verifying your email address is
              not the same as verifying your identity. We'll email you when there's an update.
            </StatusPanel>
          )}
          {kase.status === 'CONSENT_PENDING' && <ConsentStep kase={kase} onChanged={() => onboarding.refresh(true)} />}
          {kase.status === 'READY_FOR_ACTIVATION' && (
            <StatusPanel icon={<CheckCircle2 />} tone="success" title="You're all set — almost there">
              You've completed every step. Your care coordinator will activate your account shortly, and we'll let you
              know when it's done.
            </StatusPanel>
          )}
          {kase.status === 'ACTIVE' && (
            <StatusPanel icon={<CheckCircle2 />} tone="success" title="Your account is active">
              Onboarding is complete.{' '}
              <Link to="/patient" className="font-medium text-primary underline-offset-4 hover:underline">
                Go to your home page
              </Link>
            </StatusPanel>
          )}
          {stopped && (
            <StatusPanel
              icon={<XCircle />}
              tone="danger"
              title={kase.status === 'REJECTED' ? 'Registration not approved' : 'Registration closed'}
            >
              {kase.closedReason ?? 'Please contact your care organization for more information.'}
            </StatusPanel>
          )}
        </div>
        <NextStepsPanel kase={kase} />
      </div>
    </>
  );
}

function StepPanel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Section title={title} description={description} card>
      {children}
    </Section>
  );
}

const PANEL_TONE = {
  info: 'bg-info-soft text-info',
  success: 'bg-success-soft text-success',
  danger: 'bg-destructive-soft text-destructive',
} as const;

function StatusPanel({
  icon,
  title,
  tone,
  children,
}: {
  icon: ReactNode;
  title: string;
  tone: keyof typeof PANEL_TONE;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-10 text-center shadow-xs" aria-live="polite">
      <span className={`flex size-12 items-center justify-center rounded-full [&_svg]:size-6 ${PANEL_TONE[tone]}`} aria-hidden>
        {icon}
      </span>
      <h2 className="type-section">{title}</h2>
      <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">{children}</p>
    </section>
  );
}

/** Who acts next and what happens after — so the patient never wonders whether they need to do something. */
function NextStepsPanel({ kase }: { kase: OnboardingCase }) {
  const next = nextActor(kase.status);
  const Icon = next.who === 'you' ? CircleUserRound : next.who === 'team' ? UsersRound : ShieldCheck;
  return (
    <aside className="rounded-xl border bg-surface-muted/60 p-5" aria-labelledby="next-steps-title">
      <h2 id="next-steps-title" className="type-overline text-muted-foreground">
        What happens next
      </h2>
      <div className="mt-3 flex gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="text-sm font-medium">
            {next.who === 'you' ? 'Your turn' : next.who === 'team' ? 'Your care team’s turn' : 'Nothing to do'}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{next.text}</p>
        </div>
      </div>
      <p className="mt-4 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
        Your details are only shared with your care organization. Verifying your email confirms you control the
        address; your identity is reviewed separately by staff.
      </p>
    </aside>
  );
}

function ReviewStep({
  kase,
  saving,
  onEdit,
  onSubmit,
}: {
  kase: OnboardingCase;
  saving: boolean;
  onEdit: (s: InfoPart) => void;
  onSubmit: () => void;
}) {
  const d = kase.draft ?? {};
  return (
    <StepPanel
      title="Review & submit"
      description="Check your details. After you submit, your care team reviews them before you continue."
    >
      <div className="grid gap-6">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="type-card-title">About you</h3>
            <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onEdit('about')}>
              Edit<span className="sr-only"> about you</span>
            </Button>
          </div>
          <DescriptionList
            items={[
              { label: 'Name', value: [d.givenName, d.familyName].filter(Boolean).join(' ') },
              { label: 'Date of birth', value: d.birthDate ? formatPlainDate(d.birthDate) : undefined },
              {
                label: 'Administrative gender',
                value: d.administrativeGender ? GENDER_LABEL[d.administrativeGender] : undefined,
              },
            ]}
          />
        </div>
        <div className="border-t pt-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="type-card-title">Contact & preferences</h3>
            <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onEdit('contact')}>
              Edit<span className="sr-only"> contact and preferences</span>
            </Button>
          </div>
          <DescriptionList
            items={[
              { label: 'Email', value: kase.email },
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
        </div>
        <div className="flex flex-wrap gap-2 border-t pt-5">
          <Button variant="outline" onClick={() => onEdit('contact')} disabled={saving}>
            Back
          </Button>
          <Button onClick={onSubmit} loading={saving}>
            Submit for review
          </Button>
        </div>
      </div>
    </StepPanel>
  );
}

function ConsentStep({ kase, onChanged }: { kase: OnboardingCase; onChanged: () => void }) {
  const docs = useConsentDocuments(kase.organizationId);
  if (docs.loading && !docs.data) return <LoadingState rows={2} label="Loading consent documents" />;
  if (docs.error) return <ErrorState error={docs.error} onRetry={() => docs.refresh()} />;
  const statusFor = (documentId: string) => kase.consents.find((c) => c.documentId === documentId);
  const required = docs.data!.filter((d) => d.requiredForOnboarding);
  const remaining = required.filter((d) => statusFor(d.documentId)?.status !== 'ACCEPTED').length;
  return (
    <div className="grid gap-4">
      <Alert variant="info">
        <ShieldCheck aria-hidden />
        <AlertTitle>
          {remaining > 0 ? `${remaining} required document${remaining === 1 ? '' : 's'} left to review` : 'Required documents accepted'}
        </AlertTitle>
        <AlertDescription>
          Required documents must be accepted to activate your account. Optional documents are up to you, and you can
          change any decision later under Consent & privacy.
        </AlertDescription>
      </Alert>
      {docs.data!.map((doc) => (
        <ConsentDocumentCard
          key={doc.versionId}
          document={doc}
          status={statusFor(doc.documentId)}
          onDecide={async (decision) => {
            try {
              await consentService.decide(doc.versionId, decision);
              toast.success(decision === 'ACCEPTED' ? 'Consent recorded' : 'Decision recorded');
              onChanged();
            } catch (e) {
              notifyError(e);
            }
          }}
        />
      ))}
    </div>
  );
}
