import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common/page-header';
import { ErrorState, LoadingState } from '@/components/feedback/page-states';
import { ReasonDialog } from '@/components/forms/reason-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useConsentDocuments, useConsentHistory } from '@/hooks/use-onboarding';
import { errorMessage } from '@/services/api-error';
import { consentService } from '@/services/consent.service';
import { ConsentDocumentCard } from './consent-document-card';
import { ConsentHistoryTable } from './consent-history';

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
  if (!mine.data || !docs.data) return <LoadingState rows={4} />;
  const reconsent = mine.data.documents.filter((d) => d.status === 'RECONSENT_REQUIRED');
  const refresh = () => mine.refresh(true);

  return (
    <>
      <PageHeader
        title="Consent & privacy"
        description="Each decision applies to a specific document version. Withdrawing consent never deletes your account or records."
      />
      {reconsent.length > 0 && (
        <Alert className="mb-6">
          <ShieldAlert aria-hidden />
          <AlertTitle>Updated documents need your review</AlertTitle>
          <AlertDescription>{reconsent.map((d) => d.title).join(', ')} changed since you last agreed.</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4">
        {docs.data.map((doc) => {
          const status = mine.data!.documents.find((d) => d.documentId === doc.documentId);
          return (
            <ConsentDocumentCard
              key={doc.versionId}
              document={doc}
              status={status}
              onDecide={async (decision) => {
                try {
                  await consentService.decide(doc.versionId, decision);
                  toast.success('Decision recorded');
                  refresh();
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
              actions={
                status?.status === 'ACCEPTED' ? (
                  <ReasonDialog
                    trigger={
                      <Button variant="ghost" className="text-destructive">
                        Withdraw consent
                      </Button>
                    }
                    title={`Withdraw consent: ${doc.title}`}
                    description="Your previous decision stays in your history. Some services may no longer be provided while this consent is withdrawn. Your account and records are not deleted."
                    confirmLabel="Withdraw"
                    optional
                    destructive
                    onConfirm={async (reason) => {
                      try {
                        await consentService.withdraw(doc.documentId, reason || undefined);
                        toast.success('Consent withdrawn');
                        refresh();
                      } catch (e) {
                        toast.error(errorMessage(e));
                      }
                    }}
                  />
                ) : undefined
              }
            />
          );
        })}
      </div>
      <section className="mt-8 grid gap-3" aria-labelledby="history-heading">
        <h2 id="history-heading" className="text-lg font-semibold">
          History
        </h2>
        <ConsentHistoryTable history={mine.data.history} />
      </section>
    </>
  );
}
