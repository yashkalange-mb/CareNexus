import { CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/app/providers/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { ErrorState, LoadingState } from '@/components/feedback/page-states';
import { FormError } from '@/components/feedback/form-error';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConsentDocumentCard } from '@/features/consent/consent-document-card';
import { useConsentDocuments, useMyOnboarding } from '@/hooks/use-onboarding';
import { formatPlainDate } from '@/lib/format';
import { errorMessage } from '@/services/api-error';
import { consentService } from '@/services/consent.service';
import { onboardingService } from '@/services/onboarding.service';
import type { OnboardingCase, OnboardingDraft } from '@/types/onboarding';
import { ContactForm, PersonalInfoForm } from './onboarding-forms';
import { OnboardingProgress, serverStep, type StepKey } from './onboarding-progress';

const COMMUNICATION_LABEL = { EMAIL: 'Email', PHONE: 'Phone call', SMS: 'Text message' } as const;

/** Step-by-step onboarding for patients. Progress is saved on the server so the patient can resume later. */
export function PatientOnboardingPage() {
  const { activeMembership } = useAuth();
  const onboarding = useMyOnboarding();
  const [localStep, setLocalStep] = useState<StepKey | null>(null);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string>();

  if (onboarding.loading && !onboarding.data) return <LoadingState rows={4} label="Loading onboarding" />;
  if (onboarding.error) return <ErrorState error={onboarding.error} onRetry={() => onboarding.refresh()} />;
  const kase = onboarding.data!;
  const fromServer = serverStep(kase.status);
  const editable = kase.status === 'INFORMATION_PENDING';
  const step: StepKey = editable && localStep ? localStep : fromServer;

  const save = async (patch: OnboardingDraft, next: StepKey) => {
    setSaving(true);
    setServerError(undefined);
    try {
      const updated = await onboardingService.saveDraft(patch);
      onboarding.setData(() => updated);
      setLocalStep(next);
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
      setLocalStep(null);
      toast.success('Submitted for review');
    } catch (e) {
      setServerError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Welcome to CareNexus"
        description={`Complete these steps to activate your patient account with ${activeMembership?.organizationName ?? 'your care organization'}.`}
      />
      <div className="grid gap-6">
        <OnboardingProgress current={step} />
        <FormError message={serverError} />
        {kase.correctionsRequestedReason && editable && (
          <Alert>
            <AlertTitle>Your care team asked for corrections</AlertTitle>
            <AlertDescription>{kase.correctionsRequestedReason}</AlertDescription>
          </Alert>
        )}
        {step === 'personal' && (
          <StepCard
            title="Personal information"
            description="We only ask for what your care team needs to identify you."
          >
            <PersonalInfoForm draft={kase.draft} saving={saving} onSave={(p) => save(p, 'contact')} />
          </StepCard>
        )}
        {step === 'contact' && (
          <StepCard title="Contact & preferences" description="How your care team can reach you.">
            <ContactForm
              draft={kase.draft}
              saving={saving}
              onBack={() => setLocalStep('personal')}
              onSave={(p) => save(p, 'review')}
            />
          </StepCard>
        )}
        {step === 'review' && <ReviewStep kase={kase} saving={saving} onEdit={setLocalStep} onSubmit={submit} />}
        {step === 'identity' && (
          <WaitingCard icon={<Clock className="size-8" />} title="Your information is being reviewed">
            A member of your care team will check your details. This is a staff review; verifying your email address is
            not the same as verifying your identity. We'll email you when there's an update.
          </WaitingCard>
        )}
        {step === 'consent' && <ConsentStep kase={kase} onChanged={() => onboarding.refresh(true)} />}
        {step === 'activation' && <ActivationState kase={kase} />}
      </div>
    </>
  );
}

function StepCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function WaitingCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
        <span className="text-primary" aria-hidden>
          {icon}
        </span>
        <h2 className="text-lg font-medium">{title}</h2>
        <p className="max-w-xl text-sm text-muted-foreground">{children}</p>
      </CardContent>
    </Card>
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
  onEdit: (s: StepKey) => void;
  onSubmit: () => void;
}) {
  const d = kase.draft ?? {};
  const rows: Array<[string, string | undefined, StepKey]> = [
    ['Name', [d.givenName, d.familyName].filter(Boolean).join(' '), 'personal'],
    ['Date of birth', d.birthDate ? formatPlainDate(d.birthDate) : undefined, 'personal'],
    ['Administrative gender', d.administrativeGender, 'personal'],
    ['Email', kase.email, 'contact'],
    ['Mobile phone', d.phone, 'contact'],
    ['Preferred language', d.preferredLanguage, 'contact'],
    [
      'Contact preference',
      d.communicationPreference ? COMMUNICATION_LABEL[d.communicationPreference] : undefined,
      'contact',
    ],
  ];
  return (
    <StepCard
      title="Review & submit"
      description="Check your details. After you submit, your care team reviews them before you can continue."
    >
      <dl className="divide-y rounded-md border">
        {rows.map(([label, value, s]) => (
          <div key={label} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="flex items-center gap-3 text-right font-medium">
              {value || <span className="font-normal text-muted-foreground">Not provided</span>}
              {label !== 'Email' && (
                <Button variant="link" size="sm" className="h-auto p-0" onClick={() => onEdit(s)}>
                  Edit
                </Button>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex gap-2">
        <Button variant="outline" onClick={() => onEdit('contact')}>
          Back
        </Button>
        <Button onClick={onSubmit} disabled={saving}>
          {saving ? 'Submitting…' : 'Submit for review'}
        </Button>
      </div>
    </StepCard>
  );
}

function ConsentStep({ kase, onChanged }: { kase: OnboardingCase; onChanged: () => void }) {
  const docs = useConsentDocuments(kase.organizationId);
  if (docs.loading && !docs.data) return <LoadingState rows={2} label="Loading consent documents" />;
  if (docs.error) return <ErrorState error={docs.error} onRetry={() => docs.refresh()} />;
  const statusFor = (documentId: string) => kase.consents.find((c) => c.documentId === documentId);
  return (
    <div className="grid gap-4">
      <Alert>
        <ShieldCheck aria-hidden />
        <AlertTitle>Review the consent documents</AlertTitle>
        <AlertDescription>
          Required documents must be accepted to activate your account. You can review and change optional choices
          later.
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
              toast.error(errorMessage(e));
            }
          }}
        />
      ))}
    </div>
  );
}

function ActivationState({ kase }: { kase: OnboardingCase }) {
  if (kase.status === 'READY_FOR_ACTIVATION') {
    return (
      <WaitingCard icon={<Clock className="size-8" />} title="Almost done">
        You've completed every step. Your care coordinator will activate your account shortly.
      </WaitingCard>
    );
  }
  if (kase.status === 'ACTIVE') {
    return (
      <WaitingCard icon={<CheckCircle2 className="size-8" />} title="Your account is active">
        Onboarding is complete.
      </WaitingCard>
    );
  }
  return (
    <WaitingCard
      icon={<Clock className="size-8" />}
      title={kase.status === 'REJECTED' ? 'Registration not approved' : 'Registration closed'}
    >
      {kase.closedReason ?? 'Please contact your care organization for more information.'}
    </WaitingCard>
  );
}
