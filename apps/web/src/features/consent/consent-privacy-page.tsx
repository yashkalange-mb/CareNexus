import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/page-header';
import { Section } from '@/components/common/section';
import { ErrorState, LoadingState } from '@/components/feedback/page-states';
import { ReasonDialog } from '@/components/forms/reason-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useConsentDocuments, useConsentHistory } from '@/hooks/use-onboarding';
import { notifyError } from '@/lib/errors';
import { consentService } from '@/services/consent.service';
import type { ConsentDocument, ConsentStatus } from '@/types/onboarding';
import { ConsentDocumentCard } from './consent-document-card';
import { ConsentHistoryTable } from './consent-history';

/** What withdrawing means, stated before the patient confirms. Treatment has a direct effect on their care. */
function withdrawConsequences(doc: ConsentDocument) {
  if (doc.type === 'TREATMENT')
    return [
      'Your care team will not be able to create or change your care plans, goals or tasks.',
      'You can still see your existing care plans and complete your own tasks.',
      'You can agree again at any time to let your care team continue.',
    ];
  return [
    'The organization will stop relying on this consent from now on.',
    'You can agree again at any time.',
  ];
}

/** Patients review documents, record or change decisions, withdraw consent and see their full history. */
export function ConsentPrivacyPage() {
  const mine = useConsentHistory();
  const docs = useConsentDocuments(mine.data?.organizationId);
  const error = mine.error ?? docs.error;
  if (error)
    return (
      <ErrorState
        error={error}
        onRetry={() => {
          mine.refresh(true);
          docs.refresh(true);
        }}
      />
    );
  if (!mine.data || !docs.data) return <LoadingState rows={4} label="Loading consent documents" />;
  const statuses = mine.data.documents;
  const reconsent = statuses.filter((d) => d.status === 'RECONSENT_REQUIRED');
  const statusFor = (doc: ConsentDocument) => statuses.find((d) => d.documentId === doc.documentId);
  const required = docs.data.filter((d) => d.requiredForOnboarding);
  const optional = docs.data.filter((d) => !d.requiredForOnboarding);
  const requiredAccepted = required.filter((d) => statusFor(d)?.status === 'ACCEPTED').length;
  const refresh = () => mine.refresh(true);

  const renderDoc = (doc: ConsentDocument) => {
    const status: ConsentStatus | undefined = statusFor(doc);
    return (
      <ConsentDocumentCard
        key={doc.versionId}
        document={doc}
        status={status}
        onDecide={async (decision) => {
          try {
            await consentService.decide(doc.versionId, decision);
            toast.success(decision === 'ACCEPTED' ? 'Thank you — your agreement is recorded' : 'Your decision is recorded');
            refresh();
          } catch (e) {
            notifyError(e);
          }
        }}
        actions={
          status?.status === 'ACCEPTED' ? (
            <ReasonDialog
              trigger={
                <Button variant="ghost-danger" size="sm">
                  Withdraw consent
                </Button>
              }
              title={`Withdraw consent: ${doc.title}`}
              description="Your earlier decision stays in your history. Your account and records are not deleted."
              confirmLabel="Withdraw"
              optional
              destructive
              hint="If you like, tell your care team why. This note is kept with your decision."
              onConfirm={async (reason) => {
                try {
                  await consentService.withdraw(doc.documentId, reason || undefined);
                  toast.success('Consent withdrawn');
                  refresh();
                } catch (e) {
                  notifyError(e);
                }
              }}
            >
              <div className="rounded-lg border bg-surface-muted/60 p-3 text-sm">
                <p className="font-medium">What happens if you withdraw</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
                  {withdrawConsequences(doc).map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            </ReasonDialog>
          ) : undefined
        }
      />
    );
  };

  return (
    <>
      <PageHeader
        title="Consent & privacy"
        description="Each decision applies to a specific version of a document. You can change your mind at any time — withdrawing consent never deletes your account or records."
        meta={
          required.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 text-primary" aria-hidden />
              <span className="tabular">
                {requiredAccepted} of {required.length} required documents accepted
              </span>
            </span>
          ) : undefined
        }
      />
      {reconsent.length > 0 && (
        <Alert variant="warning" className="mb-6">
          <ShieldAlert aria-hidden />
          <AlertTitle>Updated documents need your review</AlertTitle>
          <AlertDescription>
            {reconsent.map((d) => d.title).join(', ')} changed since you last agreed. Please read the new version and
            decide again.
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-10">
        {required.length > 0 && (
          <Section
            title="Required documents"
            description="These are needed for your care organization to provide care through CareNexus."
          >
            <div className="grid gap-4">{required.map(renderDoc)}</div>
          </Section>
        )}
        {optional.length > 0 && (
          <Section
            title="Optional documents"
            description="Agreeing is up to you. These documents are not needed to receive care through CareNexus."
          >
            <div className="grid gap-4">{optional.map(renderDoc)}</div>
          </Section>
        )}
        <Section title="History" description="Every decision you or staff recorded, newest first. History is never changed or deleted.">
          <ConsentHistoryTable history={mine.data.history} />
        </Section>
      </div>
    </>
  );
}
