import { CheckCircle2, FileText } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { StatusBadge, Tag } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/format';
import { CONSENT_TYPE_LABEL } from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { ConsentDocument, ConsentStatus } from '@/types/onboarding';

interface Props {
  document: ConsentDocument;
  status?: ConsentStatus;
  onDecide?: (decision: 'ACCEPTED' | 'DECLINED') => Promise<void>;
  actions?: ReactNode;
  /** Extra explanation shown under the document (e.g. what withdrawing means). */
  note?: ReactNode;
}

/**
 * Presents one specific document version in full before a decision is recorded against that version. Optional
 * documents give "I agree" and "Decline" equal visual weight so the layout never nudges the decision.
 */
export function ConsentDocumentCard({ document, status, onDecide, actions, note }: Props) {
  const [busy, setBusy] = useState<'ACCEPTED' | 'DECLINED' | null>(null);
  const accepted = status?.status === 'ACCEPTED';
  const decide = async (d: 'ACCEPTED' | 'DECLINED') => {
    setBusy(d);
    try {
      await onDecide?.(d);
    } finally {
      setBusy(null);
    }
  };
  const textId = `consent-text-${document.versionId}`;
  return (
    <article
      className={cn(
        'overflow-hidden rounded-xl border bg-card shadow-xs',
        status?.status === 'RECONSENT_REQUIRED' && 'border-warning-border',
      )}
      aria-labelledby={`${textId}-title`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div className="flex min-w-0 gap-3">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground"
            aria-hidden
          >
            <FileText className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 id={`${textId}-title`} className="type-card-title">
              {document.title}
            </h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span>{CONSENT_TYPE_LABEL[document.type] ?? document.type}</span>
              <span aria-hidden>·</span>
              <span>Version {document.version}</span>
              {document.publishedAt && (
                <>
                  <span aria-hidden>·</span>
                  <span>Published {formatDate(document.publishedAt)}</span>
                </>
              )}
              <Tag tone={document.requiredForOnboarding ? 'primary' : 'neutral'}>
                {document.requiredForOnboarding ? 'Required' : 'Optional'}
              </Tag>
            </p>
          </div>
        </div>
        {status && <StatusBadge domain="consent" status={status.status} />}
      </header>
      <div className="px-5 pt-4">
        <div
          id={textId}
          className="max-h-64 overflow-y-auto rounded-lg border bg-surface-muted/60 p-4 text-sm leading-relaxed whitespace-pre-line focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          tabIndex={0}
          role="document"
          aria-label={`${document.title} text`}
        >
          {document.content}
        </div>
        <details className="group mt-2 text-xs text-muted-foreground">
          <summary className="w-fit cursor-pointer rounded select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            Document details
          </summary>
          <dl className="mt-2 grid gap-1">
            <div className="flex gap-2">
              <dt>Policy version</dt>
              <dd className="font-medium text-foreground">{document.policyVersion}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="shrink-0">Fingerprint (SHA-256)</dt>
              <dd className="font-mono break-all">{document.contentHash}</dd>
            </div>
          </dl>
        </details>
        {note && <div className="mt-3 text-sm text-muted-foreground">{note}</div>}
      </div>
      <footer className="mt-4 flex flex-wrap items-center gap-2 border-t bg-surface-muted/40 px-5 py-3">
        {accepted ? (
          <p className="mr-auto inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <CheckCircle2 className="size-4 text-success" aria-hidden />
            You agreed{status?.decidedVersion ? ` to version ${status.decidedVersion}` : ''}
            {status?.decidedAt ? ` on ${formatDate(status.decidedAt)}` : ''}.
          </p>
        ) : (
          onDecide && (
            <>
              <Button
                variant={document.requiredForOnboarding ? 'default' : 'outline'}
                onClick={() => decide('ACCEPTED')}
                loading={busy === 'ACCEPTED'}
                disabled={busy !== null}
                aria-describedby={textId}
              >
                I agree
              </Button>
              {status?.status !== 'DECLINED' && (
                <Button variant="outline" onClick={() => decide('DECLINED')} loading={busy === 'DECLINED'} disabled={busy !== null}>
                  Decline
                </Button>
              )}
              {status?.decidedAt && (status.status === 'DECLINED' || status.status === 'WITHDRAWN') && (
                <span className="text-xs text-muted-foreground">
                  {status.status === 'DECLINED' ? 'Declined' : 'Withdrawn'} {formatDate(status.decidedAt)}
                </span>
              )}
            </>
          )
        )}
        {actions && <div className="ml-auto">{actions}</div>}
      </footer>
    </article>
  );
}
